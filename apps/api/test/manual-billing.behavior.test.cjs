// Explicitly isolated integration test. It refuses every DB except the temporary
// release_check container, creates uniquely-prefixed fixtures, and deletes nothing.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { randomUUID } = require('node:crypto');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, experimentalDecorators: true, esModuleInterop: true },
}).outputText, filename);
const { validateManualBilling, assertRefundLimit } = require('../src/billing/manual-billing.ts');
const { BillingService } = require('../src/billing/billing.service.ts');
const { entitlementSnapshot } = require('../src/billing/plans.ts');
const { PrismaClient } = require('@prisma/client');
let passed = 0;
async function check(name, fn) { await fn(); passed++; console.log(`PASS ${name}`); }
const stamp = Date.now();
const iso = (offset) => new Date(stamp + offset).toISOString();
const prefix = `release-billing-${randomUUID().slice(0, 8)}`;
const receipt = (extra = {}) => ({ action: 'RECEIPT', amountMinor: 1000, currency: 'CNY', reference: `${prefix}-${randomUUID()}`, occurredAt: iso(-120000), reason: '确认人工到账', periodStart: iso(-3600000), periodEnd: iso(30 * 86400000), ...extra });

(async () => {
  await check('strict dates reject impossible calendar dates and ambiguous timezone', async () => {
    for (const occurredAt of ['2026-02-30T10:00:00Z', '2026-01-01', '2026-01-01T10:00:00', 'invalid', iso(120000)]) {
      assert.throws(() => validateManualBilling(receipt({ occurredAt })), /时间/);
    }
  });
  await check('money and periods reject zero, unsafe amounts, wrong currency and invalid ends', async () => {
    for (const amountMinor of [0, -1, 1.2, Number.MAX_SAFE_INTEGER + 1]) assert.throws(() => validateManualBilling(receipt({ amountMinor })));
    assert.throws(() => validateManualBilling(receipt({ currency: 'EUR' })));
    assert.throws(() => validateManualBilling(receipt({ periodEnd: iso(-3600001) })));
    assert.throws(() => validateManualBilling(receipt({ periodEnd: '2026-02-30T10:00:00Z' })));
  });
  await check('cancel cannot smuggle financial fields and refund cannot precede receipt', async () => {
    assert.throws(() => validateManualBilling({ action: 'CANCEL', reason: '取消服务', occurredAt: iso(-1000), amountMinor: 100 }));
    const paid = receipt();
    assert.throws(() => assertRefundLimit(paid, [], { action: 'REFUND', currency: 'CNY', amountMinor: 100, occurredAt: iso(-180000) }), /早于/);
  });
  if (process.argv.includes('--pure')) { console.log(`${passed} passed (pure only)`); return; }
  const url = process.env.RELEASE_TEST_DATABASE_URL;
  if (!url) throw Error('Set RELEASE_TEST_DATABASE_URL explicitly to the isolated release_check database');
  const parsed = new URL(url);
  assert.equal(parsed.hostname, '127.0.0.1'); assert.equal(parsed.port, '55439'); assert.equal(parsed.pathname, '/release_check');
  const db = new PrismaClient({ datasourceUrl: url });
  const service = new BillingService(db, { usage: async () => ({ members: 0, pages: 0, products: 0, customDomains: 0, forms: 0 }) });
  const fixture = async () => db.tenant.create({ data: { slug: `${prefix}-${randomUUID().slice(0, 8)}`, name: prefix, subscription: { create: { planKey: 'free', status: 'TRIALING', trialEndsAt: new Date(iso(86400000)), entitlements: entitlementSnapshot('free') } } } });
  const update = (tenant, manual, extra = {}) => service.update(tenant.id, { idempotencyKey: `${prefix}-${randomUUID()}`, manual, ...extra }, 'release-billing-test');
  try {
    const a = await fixture(), b = await fixture();
    const paid = receipt(); const key = `${prefix}-receipt`;
    let originalReceiptId;
    await check('concurrent same-key receipt grants one version and one ledger record', async () => {
      const results = await Promise.all([update(a, paid, { idempotencyKey: key, planKey: 'pro' }), update(a, paid, { idempotencyKey: key, planKey: 'pro' })]);
      assert.equal(results[0].status, 'ACTIVE'); assert.equal(results[0].currentPeriodEnd, paid.periodEnd);
      const sub = await db.subscription.findUnique({ where: { tenantId: a.id } });
      assert.equal(sub.version, 2); assert.equal(sub.planKey, 'pro');
      const records = await db.subscriptionEvent.findMany({ where: { subscriptionId: sub.id } });
      assert.equal(records.length, 1); originalReceiptId = records[0].id;
    });
    await check('exact replay works after the original paid period has elapsed', async () => {
      const now = Date.now; Date.now = () => stamp + 90 * 86400000;
      try { assert.equal((await update(a, paid, { idempotencyKey: key, planKey: 'pro' })).version, 2); }
      finally { Date.now = now; }
    });
    await check('normalized property order and whitespace produce the same replay identity', async () => {
      const reordered = { reason: ` ${paid.reason} `, periodEnd: paid.periodEnd, periodStart: paid.periodStart, occurredAt: paid.occurredAt, reference: ` ${paid.reference} `, currency: paid.currency, amountMinor: paid.amountMinor, action: paid.action };
      assert.equal((await update(a, reordered, { idempotencyKey: key, planKey: 'pro' })).version, 2);
    });
    await check('idempotency key cannot cross tenant or mutate its recorded amount', async () => {
      await assert.rejects(update(b, paid, { idempotencyKey: key, planKey: 'pro' }), /幂等键/);
      await assert.rejects(update(a, { ...paid, amountMinor: 900 }, { idempotencyKey: key, planKey: 'pro' }), /幂等键/);
    });
    await check('external reference cannot be re-registered with whitespace or under another tenant', async () => {
      await assert.rejects(update(a, { ...paid, reference: ` ${paid.reference} ` }), /流水号/);
      await assert.rejects(update(b, paid), /流水号/);
    });
    await check('concurrent cross-tenant external reference admits exactly one receipt', async () => {
      const c = await fixture(), d = await fixture(), payment = receipt();
      const results = await Promise.allSettled([update(c, payment), update(d, payment)]);
      assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
      assert.match(results.find((r) => r.status === 'rejected').reason.message, /流水号|并发/);
    });
    const refund = (extra = {}) => ({ action: 'REFUND', amountMinor: 700, currency: 'CNY', reference: `${prefix}-${randomUUID()}`, occurredAt: iso(-1000), reason: '人工原路退款', receiptId: originalReceiptId, ...extra });
    await check('refund rejects foreign receipt, wrong currency and backdated refund', async () => {
      await assert.rejects(update(b, refund()), /原收款/);
      await assert.rejects(update(a, refund({ currency: 'USD' })), /币种/);
      await assert.rejects(update(a, refund({ occurredAt: iso(-180000) })), /早于/);
    });
    await check('concurrent partial refunds cannot exceed the receipt', async () => {
      const results = await Promise.allSettled([update(a, refund()), update(a, refund())]);
      assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
      const records = (await service.get(a.id)).manualRecords.filter((r) => r.action === 'REFUND');
      assert.equal(records.reduce((sum, r) => sum + r.amountMinor, 0), 700);
      await update(a, refund({ amountMinor: 300 }));
      await assert.rejects(update(a, refund({ amountMinor: 1 })), /累计退款/);
    });
    const cancel = { action: 'CANCEL', occurredAt: iso(-1000), reason: '客户取消续费' };
    await check('period-end cancellation preserves paid access and renewal clears cancellation', async () => {
      const result = await update(a, cancel, { cancelAtPeriodEnd: true });
      assert.equal(result.status, 'ACTIVE'); assert.equal(result.cancelAtPeriodEnd, true);
      const renewal = await update(a, receipt({ periodEnd: iso(60 * 86400000) }));
      assert.equal(renewal.cancelAtPeriodEnd, false); assert.equal(renewal.status, 'ACTIVE');
    });
    await check('invalid cancellation combinations fail without changing subscription version', async () => {
      const before = await service.get(a.id);
      await assert.rejects(update(a, cancel, { cancelAtPeriodEnd: true, status: 'CANCELED' }), /冲突/);
      await assert.rejects(update(b, cancel, { cancelAtPeriodEnd: true }), /到期/);
      await assert.rejects(update(a, receipt({ occurredAt: '2026-02-30T12:00:00Z' })), /时间/);
      assert.equal((await service.get(a.id)).version, before.version);
    });
    await check('ledger insert failure rolls back subscription and legacy plan together', async () => {
      const fresh = await fixture();
      const failingDb = new Proxy(db, { get(target, property) {
        if (property !== '$transaction') return target[property];
        return (fn, options) => target.$transaction((tx) => fn(new Proxy(tx, { get(inner, key) {
          if (key !== 'subscriptionEvent') return inner[key];
          return new Proxy(inner.subscriptionEvent, { get(delegate, method) {
            if (method === 'create') return async () => { throw Error('injected ledger failure'); };
            return delegate[method];
          } });
        } })), options);
      } });
      const failingService = new BillingService(failingDb, { usage: async () => ({}) });
      await assert.rejects(failingService.update(fresh.id, { manual: receipt(), planKey: 'pro', idempotencyKey: `${prefix}-${randomUUID()}` }, 'release-test'), /injected/);
      const tenant = await db.tenant.findUnique({ where: { id: fresh.id }, include: { subscription: { include: { events: true } } } });
      assert.equal(tenant.plan, 'free'); assert.equal(tenant.subscription.planKey, 'free');
      assert.equal(tenant.subscription.version, 1); assert.equal(tenant.subscription.events.length, 0);
    });
    await check('immediate cancellation marks canceled without deleting paid history', async () => {
      const result = await update(a, cancel, { cancelAtPeriodEnd: false });
      assert.equal(result.status, 'CANCELED'); assert.ok(result.manualRecords.some((r) => r.id === originalReceiptId));
    });
    console.log(`${passed} passed; fixtures retained with prefix ${prefix}`);
  } finally { await db.$disconnect(); }
})().catch((error) => { console.error(error); process.exitCode = 1; });
