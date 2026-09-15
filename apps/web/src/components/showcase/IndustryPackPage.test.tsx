// @vitest-environment jsdom
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import packs from '@/lib/showcase/packs.generated.json';
import { IndustryPackPage } from './IndustryPackPage';

describe('industry demo matches editable content', () => {
  for (const industry of ['hardware', 'beauty', 'packaging', 'bags', 'machinery', 'electronics']) {
    it(`${industry}: renders every page without lost blocks or tenant navigation`, () => {
      const pack = packs.find(p => p.key === `showcase-${industry}`)!;
      const supported = ['hero','imageText','features','steps','cta','richText'];
      const validRoutes = new Set(pack.pages.map(p => {
        const local = p.slug.replace(`demo-${industry}-`, '');
        return `/showcase/${industry}/${local === 'home' ? '' : ['products','capabilities','process','about','contact'].includes(local) ? local : `products/${local}`}?style=signature`;
      }));
      for (const entry of pack.pages) {
        expect(entry.blocks.every(b => supported.includes(b.type))).toBe(true);
        const html = renderToStaticMarkup(<IndustryPackPage industry={industry} page={entry.slug.replace(`demo-${industry}-`, '')} href={p=>`/showcase/${industry}/${p}?style=signature`}/>);
        const document = new DOMParser().parseFromString(html, 'text/html');
        expect(document.querySelectorAll('h1')).toHaveLength(1);
        for (const a of document.querySelectorAll('a')) expect(validRoutes.has(a.getAttribute('href')!)).toBe(true);
        for (const b of entry.blocks) {
          if ('heading' in b.props && b.props.heading) expect(document.body.textContent).toContain(b.props.heading);
        }
      }
    });
  }
});
