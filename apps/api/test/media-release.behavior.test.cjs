// Uses only the explicitly named disposable release database; never deletes data.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const { randomUUID } = require('node:crypto');
require.extensions['.ts'] = (m, f) => m._compile(ts.transpileModule(fs.readFileSync(f, 'utf8'), { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, experimentalDecorators: true, esModuleInterop: true } }).outputText, f);
const { mediaBudgetBytes, mediaLimits, assertMediaQuota } = require('../src/media/media-quota.ts');
const { MediaService } = require('../src/media/media.service.ts');
const { MediaController } = require('../src/media/media.controller.ts');
const { PrismaClient } = require('@prisma/client');
let passed = 0;
async function check(name, fn) { await fn(); passed++; console.log(`PASS ${name}`); }
(async () => {
  await check('unknown sizes reserve budget; images include derivatives', () => {
    assert.equal(mediaBudgetBytes(100, 'image/png'), 400);
    assert.equal(mediaBudgetBytes(undefined, 'application/pdf'), 20 * 1024 ** 2);
    assert.equal(mediaBudgetBytes(0, 'image/png'), 80 * 1024 ** 2);
    assert.equal(mediaLimits({ MEDIA_TENANT_MAX_BYTES: '-1' }).bytes, 1024 ** 3);
    assert.throws(() => assertMediaQuota(90, 0, 11, { bytes: 100, count: 1 }));
    assert.throws(() => assertMediaQuota(0, 1, 1, { bytes: 100, count: 1 }));
  });
  await check('failed metadata commit removes uploaded object', async () => {
    const removed = [];
    const expected = Error('quota');
    const controller = new MediaController({ create: async () => { throw expected; } }, { put: async () => 'https://test.invalid/a.pdf', remove: async key => removed.push(key) }, {}, {});
    await assert.rejects(controller.upload({ tenantId: 'isolated-tenant' }, { originalname: 'a.pdf', mimetype: 'application/pdf', size: 4, buffer: Buffer.from('test') }, {}), expected);
    assert.equal(removed.length, 1);
    assert.ok(removed[0].startsWith('isolated-tenant/'));
  });
  const url = process.env.RELEASE_TEST_DATABASE_URL;
  if (!url) throw Error('RELEASE_TEST_DATABASE_URL required');
  const parsed = new URL(url);
  assert.equal(parsed.hostname, '127.0.0.1'); assert.equal(parsed.port, '55439'); assert.equal(parsed.pathname, '/release_check');
  const db = new PrismaClient({ datasourceUrl: url });
  try {
    process.env.MEDIA_TENANT_MAX_BYTES = '100'; process.env.MEDIA_TENANT_MAX_FILES = '10';
    const service = new MediaService(db);
    const tenant = await db.tenant.create({ data: { slug: `release-media-${randomUUID()}`, name: 'Isolated media test' } });
    const ctx = { tenantId: tenant.id };
    await check('concurrent uploads cannot exceed shared tenant budget', async () => {
      const results = await Promise.allSettled([1, 2].map(i => service.create(ctx, { url: `https://test.invalid/${i}`, mimeType: 'application/pdf', size: 60 })));
      assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
      assert.equal(await db.mediaAsset.count({ where: { tenantId: tenant.id } }), 1);
      assert.equal(results.find(r => r.status === 'rejected').reason.getStatus(), 402);
    });
    await check('tenant media listing does not expose another tenant files', async () => {
      assert.equal((await service.list({ tenantId: 'does-not-exist' })).length, 0);
      assert.equal((await service.list(ctx)).length, 1);
    });
  } finally { await db.$disconnect(); }
  console.log(`${passed} passed`);
})().catch(e => { console.error(e); process.exitCode = 1; });
