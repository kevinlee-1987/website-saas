import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { INDUSTRIES, PAGE_NAMES } from './catalog';
import assets from './assets.json';
describe('curated demo content integrity',()=>{
  it('ships six complete industry catalogs with unique routable products and local licensed assets',()=>{
    expect(INDUSTRIES).toHaveLength(6);expect(new Set(INDUSTRIES.map(d=>d.slug)).size).toBe(6);expect(Object.keys(PAGE_NAMES)).toHaveLength(6);
    const files=new Set(assets.map(a=>a.file));
    for(const demo of INDUSTRIES){expect(demo.products).toHaveLength(8);expect(new Set(demo.products.map(p=>p.slug)).size).toBe(8);
      for(const name of [demo.hero,demo.detail,...demo.products.map(p=>p.image)])expect(files.has(name)).toBe(true);
      for(const p of demo.products){expect(demo.categories).toContain(p.category);expect(p.specs.length).toBeGreaterThanOrEqual(4);expect(p.summary.length).toBeGreaterThan(10);}
    }
    for(const a of assets){expect(a.source).toMatch(/^https:\/\/www\.pexels\.com\/photo\//);expect(existsSync(join(process.cwd(),'public/showcase',`${a.file}.webp`))).toBe(true);}
  });
});
