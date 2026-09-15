// Reviewed Pexels photo IDs only. License: https://www.pexels.com/license/
// Embedded website illustrations, not a stock-photo redistribution service.
const fs = require('node:fs/promises');
const path = require('node:path');
const sharp = require('../../api/node_modules/sharp');
const assets = require('../src/lib/showcase/assets.json');
const dir = path.resolve(__dirname, '../public/showcase');
(async () => {
  await fs.mkdir(dir, { recursive: true });
  for (const asset of assets) {
    const target = path.join(dir, `${asset.file}.webp`);
    try { await fs.access(target); console.log(`exists ${asset.file}`); continue; } catch {}
    const ext = [8066784, 14252253].includes(asset.id) ? 'png' : 'jpeg';
    const url = `https://images.pexels.com/photos/${asset.id}/pexels-photo-${asset.id}.${ext}?auto=compress&cs=tinysrgb&w=1400`;
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!response.ok) throw Error(`${asset.file}: HTTP ${response.status}`);
    const input = Buffer.from(await response.arrayBuffer());
    await sharp(input).rotate().resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toFile(target);
    console.log(`saved ${asset.file}`);
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
