const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { AiGateway } = require('../../dist/ai/ai.gateway');
const { GeminiProvider } = require('../../dist/ai/providers/gemini.provider');
const { SiteTaskService } = require('../../dist/ai/site-task.service');
const { validateSiteOutput } = require('../../dist/ai/site-output');

const url = new URL(process.env.DATABASE_URL || 'http://invalid');
assert.equal(url.hostname, '127.0.0.1');
assert.equal(url.port, '55439');
assert.equal(url.pathname, '/release_check');
assert.equal(url.username, 'release_test');
const db = new PrismaClient();
let passed = 0;
const check = async (name, work) => { await work(); passed++; console.log('PASS ' + name); };
const config = { resolveCreditsPer1k: async () => 10 };
const gateway = (prisma = db) => new AiGateway(prisma, {}, config, {}, {}, {});

async function main() {
  const id = randomUUID();
  const tenant = await db.tenant.create({ data: { slug: 'ai-recovery-' + id, name: 'AI isolated recovery test', status: 'ACTIVE', aiCredits: 100 } });
  const user = await db.user.create({ data: { email: id + '@example.invalid', password: 'not-a-login-password' } });
  await db.membership.create({ data: { tenantId: tenant.id, userId: user.id, role: 'ADMIN' } });
  const ctx = { tenantId: tenant.id, userId: user.id, slug: tenant.slug, role: 'ADMIN' };
  const ai = gateway();
  const balance = async () => (await db.tenant.findUniqueOrThrow({ where: { id: tenant.id } })).aiCredits;
  await check('insufficient reservation changes no balance or ledger', async () => {
    await assert.rejects(() => ai.reserveFlat(ctx, 101), e => e.status === 402);
    assert.equal(await balance(), 100);
    assert.equal(await db.aiCreditReservation.count({ where: { tenantId: tenant.id } }), 0);
  });
  await check('concurrent reservations only spend available balance; duplicate refund is idempotent', async () => {
    const attempts = await Promise.allSettled(Array.from({ length: 8 }, () => ai.reserveFlat(ctx, 20)));
    const reservations = attempts.filter(x => x.status === 'fulfilled').map(x => x.value);
    assert.equal(reservations.length, 5);
    assert.equal(await balance(), 0);
    await Promise.all(reservations.flatMap(r => [ai.refundFlatReservation(ctx, r), ai.refundFlatReservation(ctx, r)]));
    assert.equal(await balance(), 100);
  });
  await check('settlement replay rejects and business compensation refunds once', async () => {
    const reservation = await ai.reserveFlat(ctx, 40);
    const args = [ctx, 'site_gen', 'test:model', 100, 100, 15, 1000, reservation];
    const settled = await ai.settle(...args);
    await assert.rejects(() => ai.settle(...args), e => e.status === 409);
    assert.equal(await balance(), 85);
    await Promise.all([ai.refundUsage(ctx, settled.usage.id), ai.refundUsage(ctx, settled.usage.id)]);
    assert.equal(await balance(), 100);
    assert.equal(await db.aiUsage.count({ where: { tenantId: tenant.id } }), 1);
  });
  await check('settlement DB failure rolls back, durable reservation recovers after restart', async () => {
    const reservation = await ai.reserveFlat(ctx, 25);
    const failing = new Proxy(db, { get(target, key) {
      if (key === '$transaction') return work => target.$transaction(tx => work(new Proxy(tx, { get(t, prop) {
        if (prop === 'aiUsage') return { create: async () => { throw new Error('injected DB failure'); } };
        return t[prop];
      } })));
      return target[key];
    } });
    await assert.rejects(() => gateway(failing).settle(ctx, 'site_gen', 'test:model', 1, 1, 5, 10, reservation), /injected DB failure/);
    assert.equal(await balance(), 75);
    assert.equal((await db.aiCreditReservation.findUniqueOrThrow({ where: { id: reservation } })).status, 'RESERVED');
    await db.aiCreditReservation.update({ where: { id: reservation }, data: { expiresAt: new Date(0) } });
    await gateway().recoverReservations();
    assert.equal(await balance(), 100);
    await assert.rejects(() => ai.settle(ctx, 'site_gen', 'test:model', 1, 1, 5, 10, reservation), e => e.status === 409);
  });
  await check('failed refund retains durable intent and reconciler completes it', async () => {
    const reservation = await ai.reserveFlat(ctx, 30);
    const settled = await ai.settle(ctx, 'site_gen', 'test:model', 1, 1, 12, 10, reservation);
    const failing = new Proxy(db, { get(target, key) {
      if (key === '$transaction') return async () => { throw new Error('refund DB failure'); };
      return target[key];
    } });
    await assert.rejects(() => gateway(failing).refundUsage(ctx, settled.usage.id), /refund DB failure/);
    assert.equal((await db.aiCreditReservation.findUniqueOrThrow({ where: { id: reservation } })).status, 'REFUND_PENDING');
    await gateway().recoverReservations();
    assert.equal(await balance(), 100);
  });
  await check('task duplicate request creates one task and one job; changed input conflicts', async () => {
    const tasks = new SiteTaskService(db, {}, {}, ai);
    const key = randomUUID();
    const results = await Promise.all(Array.from({ length: 4 }, () => tasks.submit(ctx, 'brief', { businessDesc: '中文测试官网' }, key)));
    assert.equal(new Set(results.map(r => r.id)).size, 1);
    assert.equal(await db.backgroundJob.count({ where: { idempotencyKey: 'ai.site:' + results[0].id } }), 1);
    await assert.rejects(() => tasks.submit(ctx, 'brief', { businessDesc: 'different' }, key), e => e.status === 409);
    await assert.rejects(() => tasks.get({ ...ctx, userId: 'other-user' }, results[0].id), e => e.status === 404);
    await assert.rejects(() => tasks.get({ ...ctx, tenantId: 'other-tenant' }, results[0].id), e => e.status === 404);
  });
  await check('lost task fence and aborted execution prevent subsequent work', async () => {
    const task = await db.aiGenerationTask.create({ data: { tenantId: tenant.id, userId: user.id, requestKey: randomUUID(), fingerprint: 'test', step: 'brief', input: {}, status: 'RUNNING', executionId: 'new-worker' } });
    await assert.rejects(() => ai.withTask(task.id, 'old-worker', new AbortController().signal, () => ai.assertTaskActive()), /执行权/);
    const controller = new AbortController(); controller.abort();
    await assert.rejects(() => ai.withTask(task.id, 'new-worker', controller.signal, () => ai.assertTaskActive()));
  });
  await check('interrupted task refunds linked settled charge without replaying apply', async () => {
    const task = await db.aiGenerationTask.create({ data: { tenantId: tenant.id, userId: user.id, requestKey: randomUUID(), fingerprint: 'test', step: 'apply', input: {}, status: 'RUNNING', executionId: 'old-worker' } });
    await ai.withTask(task.id, 'old-worker', new AbortController().signal, async () => {
      const r = await ai.reserveFlat(ctx, 20);
      await ai.settle(ctx, 'site_gen', 'test:model', 1, 1, 8, 10, r);
    });
    let handler;
    const tasks = new SiteTaskService(db, { register: (_, fn) => { handler = fn; } }, { siteApply: () => { throw new Error('must not replay'); } }, ai);
    tasks.onModuleInit();
    await handler({ id: 'test-job', lockedBy: 'replacement-worker', payload: { taskId: task.id } }, new AbortController().signal);
    assert.equal((await tasks.get(ctx, task.id)).status, 'FAILED');
    assert.equal(await balance(), 100);
  });
  await check('stale task completion cannot overwrite terminal recovery state', async () => {
    const task = await db.aiGenerationTask.create({ data: { tenantId: tenant.id, userId: user.id, requestKey: randomUUID(), fingerprint: 'test', step: 'brief', input: { businessDesc: 'test' } } });
    let handler;
    const tasks = new SiteTaskService(db, { register: (_, fn) => { handler = fn; } }, { siteBrief: async () => {
      await db.aiGenerationTask.update({ where: { id: task.id }, data: { status: 'FAILED' } });
      return { brief: 'old response' };
    } }, ai);
    tasks.onModuleInit();
    await handler({ id: 'test-job', lockedBy: 'old-worker', payload: { taskId: task.id } }, new AbortController().signal);
    assert.equal((await tasks.get(ctx, task.id)).status, 'FAILED');
  });
  await check('invalid provider output returns reserved balance and records actual token cost', async () => {
    const controlled = new AiGateway(db, { get: () => ({ name: 'claude', modelFor: () => 'test-model' }) }, {
      ...config, resolveDefaultProvider: async () => 'claude', resolveModel: async () => 'test-model',
    }, {}, {}, {});
    controlled.invokeWithFailover = async () => ({ provider: 'claude', out: { text: '{}', tokensIn: 100, tokensOut: 100, model: 'test-model' } });
    await assert.rejects(() => controlled.run(ctx, 'site_gen', () => ({ prompt: 'test', maxTokens: 10 }), text => validateSiteOutput(text, 'apply')));
    assert.equal(await balance(), 100);
    const usage = await db.aiUsage.findFirst({ where: { tenantId: tenant.id, model: 'claude:test-model' }, orderBy: { createdAt: 'desc' } });
    assert.equal(usage.creditsConsumed, 0);
    assert.ok(usage.costMicroUsd > 0);
  });
  await check('failed queue job recovers a stranded running task and its charge', async () => {
    const task = await db.aiGenerationTask.create({ data: { tenantId: tenant.id, userId: user.id, requestKey: randomUUID(), fingerprint: 'test', step: 'apply', input: {}, status: 'RUNNING', executionId: 'interrupted-worker' } });
    await ai.withTask(task.id, 'interrupted-worker', new AbortController().signal, async () => {
      const r = await ai.reserveFlat(ctx, 20);
      await ai.settle(ctx, 'site_gen', 'test:model', 1, 1, 8, 10, r);
    });
    await db.backgroundJob.create({ data: { tenantId: tenant.id, type: 'ai.site', status: 'FAILED', payload: { taskId: task.id }, idempotencyKey: 'ai.site:' + task.id } });
    const tasks = new SiteTaskService(db, {}, {}, ai);
    await tasks.recoverFailedJobs();
    assert.equal((await tasks.get(ctx, task.id)).status, 'FAILED');
    assert.equal(await balance(), 100);
  });
  await check('production missing image provider key fails closed without network', async () => {
    const previous = process.env.NODE_ENV; process.env.NODE_ENV = 'production';
    try { await assert.rejects(() => new GeminiProvider().generateImage('test'), e => e.status === 503); }
    finally { if (previous === undefined) delete process.env.NODE_ENV; else process.env.NODE_ENV = previous; }
  });
  await check('invalid generated output does not pass business validation', async () => {
    for (const text of ['not json', '{}', '[]']) assert.throws(() => validateSiteOutput(text, 'apply'));
    assert.throws(() => validateSiteOutput('{"proposals":[{}]}', 'proposals'));
    assert.equal(validateSiteOutput('{"brief":"中文摘要"}', 'brief').brief, '中文摘要');
  });
  await check('ledger and available balance remain consistent after failures', async () => {
    const sum = await db.aiCreditTxn.aggregate({ where: { tenantId: tenant.id }, _sum: { delta: true } });
    assert.equal(100 + sum._sum.delta, await balance());
  });
  await db.backgroundJob.updateMany({ where: { tenantId: tenant.id, status: 'PENDING' }, data: { status: 'FAILED', lastError: 'Completed isolated test fixture; do not execute' } });
  console.log(`AI recovery integration: ${passed} passed; isolated tenant ${tenant.slug}`);
}
main().catch(error => { console.error(error); process.exitCode = 1; }).finally(() => db.$disconnect());
