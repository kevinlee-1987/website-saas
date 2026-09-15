// In-memory TypeScript loader: no build output, database, network, or fixtures.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, experimentalDecorators: true, esModuleInterop: true },
}).outputText, filename);
const { JobWorkerService } = require('../src/jobs/job-worker.service.ts');
const { ContentRevisionService } = require('../src/content-revision/content-revision.service.ts');
const { JobHandlerRegistry } = require('../src/jobs/job-handler.registry.ts');
const { deliverEmail } = require('../src/notifications/email.transport.ts');
const path = require('node:path');

let passed = 0;
async function check(name, fn) { await fn(); passed++; console.log(`PASS ${name}`); }
const ctx = { tenantId: 'tenant-a', userId: 'user', role: 'EDITOR' };
const worker = (db, revisions = {}, cache = {}) => new JobWorkerService(db, revisions, {}, cache, {}, {}, {}, {}, {}, {}, {}, new JobHandlerRegistry());

(async () => {
  await check('disabled module denies revision listing before reading content', async () => {
    const revisions = new ContentRevisionService({ site: { findFirst: async () => ({ modules: [] }) } });
    await assert.rejects(revisions.list(ctx, 'page', 'page-a'), /模块未启用/);
  });
  await check('revision ownership always includes tenant id', async () => {
    const db = { site: { findFirst: async () => ({ modules: ['pages'] }) }, page: { findFirst: async (q) => {
      assert.equal(q.where.tenantId, 'tenant-a'); return null;
    } } };
    await assert.rejects(new ContentRevisionService(db).get(ctx, 'page', 'foreign', 1), /内容不存在/);
  });
  await check('EDITOR cannot restore custom HTML history', async () => {
    const db = {
      $queryRaw: async () => [],
      site: { findFirst: async () => ({ modules: ['pages'] }) },
      page: { findFirst: async () => ({ id: 'p' }), findFirstOrThrow: async () => ({ renderMode: 'blocks' }) },
      contentRevision: { findFirst: async () => ({ snapshot: { renderMode: 'custom', customHtml: '<p>old</p>' } }) },
    };
    db.$transaction = (fn) => fn(db);
    await assert.rejects(new ContentRevisionService(db).restore(ctx, 'page', 'p', 1), /ADMIN/);
  });
  await check('EDITOR cannot use blocks history to overwrite current custom page', async () => {
    const db = {
      $queryRaw: async () => [],
      site: { findFirst: async () => ({ modules: ['pages'] }) },
      page: { findFirst: async () => ({ id: 'p' }), findFirstOrThrow: async () => ({ renderMode: 'custom' }) },
      contentRevision: { findFirst: async () => ({ snapshot: { renderMode: 'blocks' } }) },
    };
    db.$transaction = (fn) => fn(db);
    await assert.rejects(new ContentRevisionService(db).restore(ctx, 'page', 'p', 1), /ADMIN/);
  });
  await check('normal EDITOR restore and authorized ADMIN custom restore remain usable', async () => {
    for (const custom of [false, true]) {
      let written, recorded;
      const snapshot = { title: 'Old title', slug: 'page', content: '', renderMode: custom ? 'custom' : 'blocks', customHtml: custom ? '<p>Good</p><script>bad()</script>' : null };
      const db = {
        $queryRaw: async () => [], site: { findFirst: async () => ({ modules: ['pages'] }) },
        page: { findFirst: async () => ({ id: 'p' }), findFirstOrThrow: async () => ({ renderMode: 'blocks' }), update: async ({ data }) => { written = data; return { ...data, revisionVersion: 3 }; } },
        contentRevision: { findFirst: async () => ({ snapshot }), create: async ({ data }) => { recorded = data; } },
      };
      db.$transaction = (fn) => fn(db);
      const result = await new ContentRevisionService(db).restore({ ...ctx, role: custom ? 'ADMIN' : 'EDITOR' }, 'page', 'p', 1);
      assert.equal(result.version, 3); assert.equal(recorded.tenantId, 'tenant-a');
      assert.equal(written.title, 'Old title');
      if (custom) { assert.match(written.customHtml, /Good/); assert.doesNotMatch(written.customHtml, /script|bad\(\)/); }
    }
  });
  await check('scheduled publish rereads cancellation under row lock', async () => {
    let locked = false;
    const db = { $queryRaw: async () => { locked = true; }, page: { findFirst: async () => {
      assert.ok(locked); return { id: 'p', status: 'DRAFT' };
    } } };
    db.$transaction = (fn) => fn(db);
    await worker(db).freeze('page', 'p', 'tenant-a', new Date());
  });
  await check('rescheduled future item is not published by stale batch', async () => {
    const db = { $queryRaw: async () => [], page: { findFirst: async () => ({ status: 'SCHEDULED', publishedAt: new Date('2030-01-01') }) } };
    db.$transaction = (fn) => fn(db);
    await worker(db).freeze('page', 'p', 'tenant-a', new Date('2026-01-01'));
  });
  await check('one bad scheduled item does not block later items', async () => {
    const db = { page: { findMany: async () => [{ id: 'bad', tenantId: 'a' }, { id: 'good', tenantId: 'b' }] }, product: { findMany: async () => [] }, post: { findMany: async () => [] } };
    const seen = [], invalidated = [];
    const w = worker(db, {}, { invalidateTenant: async (id) => invalidated.push(id) });
    w.freeze = async (_, id) => { seen.push(id); if (id === 'bad') throw Error('slug conflict'); };
    await assert.rejects(w.publishScheduled(new Date()), /page:bad/);
    assert.deepEqual(seen, ['bad', 'good']); assert.deepEqual(invalidated, ['b']);
  });
  await check('completion uses lease token and attempt fencing', async () => {
    const calls = [];
    const w = worker({ backgroundJob: { updateMany: async (q) => { calls.push(q); return { count: 0 }; } } });
    w.execute = async () => {};
    await w.run({ id: 'job', status: 'RUNNING', lockedBy: 'lease-1', attempts: 2, maxAttempts: 3 });
    assert.deepEqual(calls[0].where, { id: 'job', status: 'RUNNING', lockedBy: 'lease-1', attempts: 2 });
  });
  await check('handler registry rejects duplicate registration', async () => {
    const r = new JobHandlerRegistry(); r.register('ai.site', async () => {});
    assert.throws(() => r.register('ai.site', async () => {}), /Duplicate/);
  });
  await check('heartbeat renews only the owned lease and aborts on ownership loss', async () => {
    const interval = global.setInterval, clear = global.clearInterval;
    let pulse, signal, finish;
    global.setInterval = (fn) => { pulse = fn; return { unref() {} }; };
    global.clearInterval = () => {};
    const calls = [];
    const w = worker({ backgroundJob: { updateMany: async (q) => { calls.push(q); return { count: 0 }; } } });
    w.execute = async (_, s) => { signal = s; await new Promise((resolve) => { finish = resolve; }); };
    try {
      const running = w.run({ id: 'j', lockedBy: 'lease', attempts: 1, maxAttempts: 1 });
      pulse(); await new Promise(setImmediate);
      assert.equal(signal.aborted, true);
      assert.equal(calls[0].where.lockedBy, 'lease'); assert.ok(calls[0].data.lockedAt instanceof Date);
      finish(); await running;
      assert.equal(calls[1].where.lockedBy, 'lease');
    } finally { global.setInterval = interval; global.clearInterval = clear; }
  });
  await check('email delivery has deadline and retry-stable idempotency key', async () => {
    const key = process.env.RESEND_API_KEY, fetch = global.fetch;
    process.env.RESEND_API_KEY = 'test-placeholder';
    global.fetch = async (_, options) => {
      assert.ok(options.signal instanceof AbortSignal);
      assert.equal(options.headers['Idempotency-Key'], 'job-1'); return { ok: true };
    };
    try { await deliverEmail({ to: 'test@example.test', subject: 'test', html: 'test' }, undefined, 'job-1'); }
    finally { global.fetch = fetch; if (key === undefined) delete process.env.RESEND_API_KEY; else process.env.RESEND_API_KEY = key; }
  });
  await check('proxy fails closed for timeout, server error and unknown mode; routes custom safely', async () => {
    class Response {
      constructor(body, options) { this.body = body; Object.assign(this, options); }
      static next() { return { kind: 'next' }; }
      static rewrite(url) { return { kind: 'rewrite', url }; }
    }
    const filename = path.resolve(__dirname, '../../web/src/proxy.ts');
    const output = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
    const mod = { exports: {} };
    new Function('require', 'module', 'exports', output)((id) => id === 'next/server'
      ? { NextResponse: Response } : { publicTenantHeaders: () => ({}), resolvePublicTenantSlug: () => 'tenant' }, mod, mod.exports);
    const req = { headers: { get: () => 'tenant.example.test' }, nextUrl: { pathname: '/site/pages/home', clone: () => ({ pathname: '' }) } };
    const fetch = global.fetch;
    try {
      for (const response of [null, { ok: false, status: 500 }, { ok: true, json: async () => ({ renderMode: 'unknown' }) }]) {
        global.fetch = async () => { if (!response) throw Error('timeout'); return response; };
        const result = await mod.exports.proxy(req);
        assert.equal(result.status, 503); assert.equal(result.headers['Cache-Control'], 'no-store');
      }
      global.fetch = async () => ({ ok: true, json: async () => ({ renderMode: 'custom' }) });
      assert.equal((await mod.exports.proxy(req)).url.pathname, '/site/render/home');
      global.fetch = async () => ({ ok: true, json: async () => ({ renderMode: 'blocks' }) });
      assert.equal((await mod.exports.proxy(req)).kind, 'next');
    } finally { global.fetch = fetch; }
  });
  console.log(`${passed} passed`);
})().catch((error) => { console.error(error); process.exitCode = 1; });
