// Build-time content export only. API runtime remains self-contained.
// Run with --check in verification to detect drift between previews and drafts.
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const designIndustry = require('./industry-pack-designs.cjs');
const root = path.resolve(__dirname, '../../..');
function readTs(relative) {
  const filename = path.join(root, relative);
  const compiled = ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true } }).outputText;
  const loaded = new Module(filename);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  loaded._compile(compiled, filename);
  return loaded.exports;
}
const { INDUSTRIES } = readTs('apps/web/src/lib/showcase/catalog.ts');
const { ART_DIRECTION } = readTs('apps/web/src/lib/showcase/art-direction.ts');
const block = (type, variant, props) => ({ type, variant, props });
const image = name => `/showcase/${name}.webp`;
const packs = INDUSTRIES.map(demo => {
  const art = ART_DIRECTION[demo.slug];
  const slug = name => name === 'home' ? 'home' : `demo-${demo.slug}-${name}`;
  const url = name => `/site/pages/${slug(name)}`;
  const engineering = ['hardware', 'machinery'].includes(demo.slug);
  const note = block('richText', 'default', { markdown: '**行业参考内容**：图片与选型用于展示，不代表本企业的库存、工厂、认证或交付承诺。对外发布前，请替换企业资料并确认全部内容。' });
  const cta = block('cta', engineering ? 'band' : 'boxed', { heading: '把需求整理清楚，再开始沟通', body: '准备使用场景、目标数量与参考资料，由实际供应商确认方案。', buttonLabel: '查看联系与询价方式', buttonUrl: url('contact'), image: image(demo.detail) });
  const capability = block('features', engineering ? 'list-rows' : 'grid-3', { heading: art.capability, items: demo.capabilities });
  const process = block('steps', engineering ? 'vertical' : 'horizontal', { heading: art.process, items: demo.steps });
  const story = block('imageText', demo.slug === 'packaging' ? 'overlap' : demo.slug === 'beauty' ? 'stacked' : 'image-left', { heading: art.story, body: art.intro, image: image(demo.detail) });
  const collection = block('bento', 'default', { heading: art.collection, items: [...new Map(demo.products.map(p => [p.image, p])).values()].map(p => ({ title: p.category, desc: p.summary, image: image(p.image) })) });
  const index = items => block('richText', 'default', { markdown: items.map(p => `- [${p.name}](${url(p.slug)}) — ${p.summary}`).join('\n') });
  const sections = { capability, process, story, collection };
  const heroVariants = { hardware: 'split', beauty: 'card', bags: 'fullbleed', packaging: 'minimal', machinery: 'split', electronics: 'centered' };
  const pages = [
    { title: '首页', slug: 'home', blocks: [block('hero', heroVariants[demo.slug], { heading: demo.tagline, subheading: art.intro, bgImage: image(demo.slug === 'hardware' ? demo.detail : demo.hero), ctaLabel: art.collection, ctaUrl: url('products') }), ...art.order.map(key => sections[key]), cta, note] },
    { title: art.navigation[1], slug: slug('products'), blocks: [collection, index(demo.products), note, cta] },
    { title: art.navigation[2], slug: slug('capabilities'), blocks: [capability, story, note, cta] },
    { title: art.navigation[3], slug: slug('process'), blocks: [process, block('richText', 'default', { markdown: `## 沟通前准备\n${demo.inquiryFields.map(f => `- ${f}`).join('\n')}\n\n具体参数、交期与服务范围请以双方确认资料为准。` }), cta] },
    { title: art.navigation[4], slug: slug('about'), blocks: [story, block('richText', 'default', { markdown: `## 关于本企业\n\n[待填写] 公司名称、真实业务范围与团队介绍。\n\n以下是参考站说明，请替换后发布：\n\n${demo.story}` }), note, cta] },
    { title: art.navigation[5], slug: slug('contact'), blocks: [block('richText', 'default', { markdown: `## 联系与需求准备\n\n[待填写] 公司名称、联系邮箱与电话。请先在网站设置中补充真实联系方式。\n\n${demo.inquiryFields.map(f => `- ${f}`).join('\n')}\n\n这是需求说明页，尚未收集任何资料。` }), block('cta', 'inline', { heading: '联系企业', body: '使用网站实际联系入口提交需求。发布前请检查联系方式与表单配置。', buttonLabel: '打开联系页面', buttonUrl: '/site/contact', image: image(demo.detail) }), note] },
    ...demo.products.map(p => ({ title: p.name, slug: slug(p.slug), blocks: [block('imageText', 'image-left', { heading: p.name, body: p.summary, image: image(p.image) }), block('richText', 'default', { markdown: `## 参考选型信息\n\n${p.specs.map(([k,v]) => `- **${k}**：${v}`).join('\n')}\n\n[返回全部选型](${url('products')})` }), note, cta] })),
  ];
  designIndustry({ demo, pages, block, image, url, slug, note });
  return { key: `showcase-${demo.slug}`, source: demo.blueprint, label: `${demo.label} · 完整示范包`, fit: `${demo.label}的中文可编辑示范包，含 6 个栏目与 8 个参考选型详情。发布前需替换企业资料。`, header: ['home','products','capabilities','process','about','contact'].map((name,i) => ({ label: art.navigation[i], url: url(name) })), pages };
});
const serialized = JSON.stringify(packs, null, 2) + '\n';
for (const destination of ['apps/api/src/theme/showcase-packs.generated.json', 'apps/web/src/lib/showcase/packs.generated.json']) {
  const filename = path.join(root, destination);
  if (process.argv.includes('--check')) {
    if (!fs.existsSync(filename) || fs.readFileSync(filename, 'utf8') !== serialized) throw new Error(`Content export out of date: ${destination}`);
  } else fs.writeFileSync(filename, serialized);
}
console.log(`${packs.length} industry packs, ${packs.reduce((sum,p) => sum+p.pages.length,0)} editable pages; ${process.argv.includes('--check') ? 'in sync' : 'exported'}`);
