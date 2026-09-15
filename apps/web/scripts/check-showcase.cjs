// Read-only HTTP acceptance against the local showcase. No API writes or providers.
const assert = require('node:assert/strict');
const assets = require('../src/lib/showcase/assets.json');
const base = process.env.SHOWCASE_TEST_BASE || 'http://localhost:3211';
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname),'Only a local server is allowed');
const industries = { hardware:'fm', beauty:'ml', bags:'ff', packaging:'pf', machinery:'aw', electronics:'wv' };
const checks = [];
for (const [industry,prefix] of Object.entries(industries)) {
  checks.push([`/showcase/${industry}`,200,'iframe']);
  for (const page of ['', '/products','/capabilities','/process','/about','/contact']) checks.push([`/showcase/${industry}/preview${page}`,200,'<h1']);
  for (let i=1;i<=8;i++) checks.push([`/showcase/${industry}/preview/products/${prefix}-${i}`,200,'返回']);
  checks.push([`/showcase/${industry}/start?style=editorial`,200,'选择适合你的开始方式']);
  checks.push([`/showcase/screens/${industry}.webp`,200,null]);
}
for(const a of assets) checks.push([`/showcase/${a.file}.webp`,200,null]);
checks.push(['/',200,'说清楚你的业务'],['/partners',200,'两层白标']);
checks.push(['/showcase/unknown',404,null],['/showcase/beauty/products/not-a-product',404,null],['/showcase/beauty/unknown',404,null]);
let count=0;
(async()=>{
  for(let i=0;i<checks.length;i+=4)await Promise.all(checks.slice(i,i+4).map(async([path,status,text])=>{
    const res=await fetch(base+path,{signal:AbortSignal.timeout(60000)});assert.equal(res.status,status,path);
    if(text)assert.ok((await res.text()).includes(text),path+' missing rendered content');else await res.arrayBuffer();count++;
  }));
  console.log(`${count} showcase HTTP checks passed; read-only local pages and images`);
})().catch(e=>{console.error(e);process.exitCode=1;});
