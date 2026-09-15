// No database or provider calls: exercise the real blueprint application service
// against an in-memory persistence boundary, including repeated application.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { ThemeService } = require('../dist/theme/theme.service');
const { BLUEPRINTS } = require('../dist/theme/blueprints.data');
const manifest = require('../../web/src/lib/showcase/assets.json');
const previewPacks = require('../../web/src/lib/showcase/packs.generated.json');
const signatures = new Set();
const normalize = (blocks) => blocks.map(({ id, ...block }) => block);
async function main() {
  for (const bp of BLUEPRINTS) {
    const pages = new Map();
    const prisma = {
      page: {
        findFirst: async ({ where }) => pages.get(where.slug) ?? null,
        create: async ({ data }) => { pages.set(data.slug, { id: data.slug, ...data }); },
      },
      site: { findFirst: async () => ({ id: 'test-site' }), update: async () => ({}) },
    };
    const service = new ThemeService(prisma, {});
    service.ensureTemplate = async () => 'test-template';
    service.createTheme = async () => ({ id: 'test-theme' });
    const ctx = { tenantId: 'template-acceptance', slug: 'template-acceptance' };
    const preview = service.listBlueprints(ctx.tenantId).find((b) => b.key === bp.key).preview;
    const applied = await service.applyBlueprint(ctx, bp.key);
    assert.equal(applied.pagesCreated, bp.pages.length);
    for (const page of bp.pages) {
      for (const cta of page.blocks.filter((block) => block.type === 'cta')) {
        assert.match(cta.props.image ?? '', /^\/showcase\/[a-z0-9-]+\.webp$/, `${bp.key}/${page.slug}: CTA keeps an image for split-image skin variants`);
      }
    }
    const home = pages.get(bp.landingSlug);
    assert.equal(home.status, 'DRAFT');
    assert.deepEqual(normalize(home.blocks), normalize(preview), `${bp.key}: preview equals persisted draft`);
    const pack = previewPacks.find(p => p.key === bp.key);
    if (pack) {
      assert.equal(pack.pages.length, 14);
      const validUrls = new Set([...pack.pages.map(p => `/site/pages/${p.slug}`), '/site/contact']);
      for (const expected of pack.pages) {
        const saved = pages.get(expected.slug);
        assert.equal(saved.status, 'DRAFT');
        assert.deepEqual(normalize(saved.blocks), expected.blocks, `${bp.key}/${expected.slug}: full preview survives sanitizer`);
        for (const link of JSON.stringify(expected.blocks).match(/\/site\/[a-z0-9/-]+/g) ?? []) {
          assert.ok(validUrls.has(link), `${bp.key}: broken internal link ${link}`);
        }
        for (const url of JSON.stringify(expected.blocks).match(/\/showcase\/[a-z0-9-]+\.webp/g) ?? []) {
          assert.ok(fs.existsSync(path.join(__dirname, '../../web/public', url)));
          assert.ok(manifest.some(a => url === `/showcase/${a.file}.webp`));
        }
      }
      for (const nav of [...bp.header, ...bp.footer]) assert.ok(validUrls.has(nav.url));
    }
    const urls = JSON.stringify(preview).match(/\/showcase\/[a-z0-9-]+\.webp/g) ?? [];
    assert.ok(urls.length >= 3, `${bp.key}: material-filled preview`);
    for (const url of urls) {
      assert.ok(fs.existsSync(path.join(__dirname, '../../web/public', url)));
      assert.ok(manifest.some((a) => url === `/showcase/${a.file}.webp`));
    }
    const signature = preview.map((b) => `${b.type}:${b.variant}`).join('|');
    assert.ok(!signatures.has(signature), `${bp.key}: distinct composition`);
    signatures.add(signature);
    home.blocks[0].props.heading = 'Customer-confirmed content';
    const repeated = await service.applyBlueprint(ctx, bp.key);
    assert.equal(repeated.pagesCreated, 0);
    assert.equal(pages.get(bp.landingSlug).blocks[0].props.heading, 'Customer-confirmed content');
    console.log(`PASS ${bp.key}: assets, composition, preview/draft parity, repeat preserves content`);
  }
  console.log(`PASS ${BLUEPRINTS.length} templates; no external writes`);
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
