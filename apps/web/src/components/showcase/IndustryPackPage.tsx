import packs from '@/lib/showcase/packs.generated.json';
import { Markdown } from '@/components/site/Markdown';
import { HeroBlock, ImageTextBlock, FeaturesBlock, StepsBlock, CtaBlock } from '@/components/site/blocks/sections';
import { asHero, asImageText, asFeatures, asSteps, asCta, asRichText } from '@/components/site/blocks/types';

export function hasIndustryDesign(industry: string) {
  return packs.some(p => p.key === `showcase-${industry}`);
}

// Public demo and editable drafts consume exactly the same content export.
// Only navigation is mapped from tenant routes to the demonstration routes.
export function IndustryPackPage({ industry, page, href }: { industry: string; page: string; href: (page: string) => string }) {
  const pack = packs.find(p => p.key === `showcase-${industry}`);
  const pageSlug = !page || page === 'home' ? 'home' : `demo-${industry}-${page}`;
  const entry = pack?.pages.find(p => p.slug === pageSlug);
  if (!entry) return null;
  const mapUrl = (value: string) => value.replace(/\/site\/pages\/([a-z0-9-]+)|\/site\/contact/g, (_, target: string | undefined) => {
    if (!target) return href('contact');
    if (target === 'home') return href('');
    const local = target.replace(`demo-${industry}-`, '');
    return href(['products', 'capabilities', 'process', 'about', 'contact'].includes(local) ? local : `products/${local}`);
  });
  const hasHeading = entry.blocks.some(b => b.type === 'hero' || (b.type === 'richText' && /^# /m.test(String(b.props.markdown ?? ''))));
  return <>{!hasHeading&&<h1 className="sr-only">{entry.title}</h1>}{entry.blocks.map((b, i) => {
    const p: Record<string, unknown> = Object.fromEntries(Object.entries(b.props).map(([key, value]) => [key, typeof value === 'string' ? mapUrl(value) : value]));
    switch (b.type) {
      case 'hero': return <HeroBlock key={i} {...asHero(p)} variant={b.variant} bleed={false}/>;
      case 'imageText': return <ImageTextBlock key={i} {...asImageText(p)} variant={b.variant}/>;
      case 'features': return <FeaturesBlock key={i} {...asFeatures(p)} variant={b.variant}/>;
      case 'steps': return <StepsBlock key={i} {...asSteps(p)} variant={b.variant}/>;
      case 'cta': return <CtaBlock key={i} {...asCta(p)} variant={b.variant}/>;
      case 'richText': return <section key={i} className="mx-auto max-w-6xl px-5 py-8 sm:py-12"><Markdown content={asRichText(p).markdown}/></section>;
      default: return null;
    }
  })}</>;
}
