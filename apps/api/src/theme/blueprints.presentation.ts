import type { Blueprint, BpBlock } from './blueprints.data';

// Curated, locally hosted Pexels references. License/source inventory:
// apps/web/src/lib/showcase/assets.json. These are editable illustrations,
// never tenant product records, certifications or customer endorsements.
type Presentation = {
  images: string[];
  hero: string;
  gallery: string;
  story: string;
  body: string;
  order: string[];
};
const presentations: Record<string, Presentation> = {
  'b2b-hardware': { images: ['hardware-detail', 'hardware-workshop', 'hardware-parts'], hero: 'split', gallery: 'bento', story: 'From material to finished component', body: 'Start with a drawing, material grade and surface requirement. Use the reference imagery to plan your own component and workshop photography.', order: ['hero', 'features', 'story', 'gallery', 'steps', 'productGrid', 'cta'] },
  'b2b-cosmetics': { images: ['beauty-collection', 'beauty-serum', 'beauty-bottle'], hero: 'fullbleed', gallery: 'masonry', story: 'A collection starts with a formulation brief', body: 'Define the product texture, intended market and packaging direction before developing the range. Replace these styling references with your approved samples.', order: ['hero', 'gallery', 'story', 'features', 'productGrid', 'steps', 'cta'] },
  'b2b-jewelry': { images: ['jewelry-chain', 'jewelry-pendant'], hero: 'minimal', gallery: 'carousel-strip', story: 'Small details, a distinct collection', body: 'Explore chain proportions, pendant shapes and finish directions. The photographs illustrate a styling direction, not an available product catalogue.', order: ['hero', 'gallery', 'features', 'story', 'steps', 'productGrid', 'cta'] },
  'b2b-bags': { images: ['bags-leather', 'bags-studio'], hero: 'fullbleed', gallery: 'grid', story: 'Designed around the way it is carried', body: 'Build the brief around daily use, internal organization and material feel. Use the reference selection to discuss silhouette and construction.', order: ['hero', 'story', 'gallery', 'productGrid', 'features', 'steps', 'cta'] },
  'b2b-pet': { images: ['pet-play'], hero: 'card', gallery: 'grid', story: 'Start with the animal and its everyday routine', body: 'Consider size, play habits and cleaning needs before choosing materials. Lifestyle references help communicate the intended use of the range.', order: ['hero', 'features', 'story', 'steps', 'productGrid', 'gallery', 'cta'] },
  'b2b-emobility': { images: ['mobility-street'], hero: 'fullbleed', gallery: 'carousel-strip', story: 'Plan for the complete urban journey', body: 'Define riding conditions, storage and service requirements together. This street scene is a use-case illustration, not a claim about a vehicle specification.', order: ['hero', 'steps', 'story', 'features', 'gallery', 'productGrid', 'cta'] },
  'b2b-toys': { images: ['toys-wood'], hero: 'card', gallery: 'bento', story: 'Room to build, discover and play', body: 'Start with an age group, play pattern and material direction. This play scene illustrates the concept; product safety and market requirements must be confirmed for the actual range.', order: ['hero', 'story', 'features', 'productGrid', 'steps', 'gallery', 'cta'] },
  'b2b-packaging': { images: ['packaging-box', 'packaging-material'], hero: 'minimal', gallery: 'bento', story: 'Structure before decoration', body: 'Match board, insert and closure to the product and shipping route. These material references provide a starting point for discussing a physical packaging sample.', order: ['hero', 'story', 'steps', 'gallery', 'features', 'productGrid', 'cta'] },
  'b2b-machinery': { images: ['machinery-system', 'machinery-factory'], hero: 'split', gallery: 'carousel-strip', story: 'Define the process before selecting the equipment', body: 'Bring the process flow, available footprint and target operating conditions into the first discussion. Factory imagery is illustrative and should be replaced with your own installation photos.', order: ['hero', 'steps', 'features', 'story', 'productGrid', 'gallery', 'cta'] },
  'b2b-powertools': { images: ['tools-drill', 'hardware-workshop'], hero: 'split', gallery: 'grid', story: 'Built around the task at hand', body: 'Describe the workpiece, working environment and expected duty cycle. Reference photography shows a machining task without implying a particular tool model or performance rating.', order: ['hero', 'productGrid', 'story', 'features', 'gallery', 'steps', 'cta'] },
  'b2b-electronics': { images: ['electronics-white', 'electronics-black'], hero: 'centered', gallery: 'bento', story: 'Turn a use case into a product brief', body: 'Bring form factor, connectivity and packaging into one brief. The audio references illustrate a design direction and do not represent a stocked model.', order: ['hero', 'gallery', 'productGrid', 'features', 'story', 'steps', 'cta'] },
  'b2b-classic': { images: ['hardware-workshop', 'hardware-parts'], hero: 'split', gallery: 'grid', story: 'A clear brief makes sourcing easier', body: 'Organize product requirements, sample approval and delivery planning in one place. Replace the manufacturing references with your own business imagery.', order: ['hero', 'story', 'features', 'gallery', 'productGrid', 'steps', 'cta'] },
  'blog-editorial': { images: ['bags-studio', 'packaging-material'], hero: 'minimal', gallery: 'carousel-strip', story: 'Notes on materials and making', body: 'An editorial starting point for sharing design decisions, material studies and work in progress. Photographs are illustrative references.', order: ['hero', 'story', 'blogList', 'gallery', 'features', 'cta'] },
  'corp-clean': { images: ['machinery-factory', 'hardware-workshop'], hero: 'centered', gallery: 'grid', story: 'Make your work visible', body: 'Explain the problems your team solves and document the way you work. Replace illustrative images with your team and completed projects before presenting them as company evidence.', order: ['hero', 'features', 'story', 'steps', 'gallery', 'cta'] },
};

export function withPresentation(blueprint: Blueprint): Blueprint {
  const p = presentations[blueprint.key];
  if (!p) return blueprint;
  const images = p.images.map((name) => `/showcase/${name}.webp`);
  const fill = (block: BpBlock, i: number): BpBlock => {
    const props = { ...block.props };
    if (block.type === 'hero' && !props.bgImage) props.bgImage = images[i % images.length];
    if (block.type === 'imageText' && !props.image) props.image = images[i % images.length];
    if (block.type === 'gallery') props.images = images.map((url) => ({ url }));
    // Keep an image ready even when the current variant does not display it:
    // switching a skin can turn any CTA/banner into its image variant later.
    if (block.type === 'cta' && !props.image) props.image = images[(i + 1) % images.length];
    if (block.type === 'banner' && !props.bgImage) props.bgImage = images[(i + 1) % images.length];
    return { ...block, props };
  };
  return { ...blueprint, pages: blueprint.pages.map((page) => {
    // Placeholder client names/quotes are not evidence and should not ship in a starter.
    let blocks = page.blocks.filter((b) => !['testimonials', 'logoWall', 'stats'].includes(b.type)).map(fill);
    if (page.slug === blueprint.landingSlug) {
      blocks = blocks.map((b) => b.type === 'hero' ? { ...b, variant: p.hero } : b);
      const story: BpBlock = { type: 'imageText', variant: p.hero === 'minimal' ? 'stacked' : 'image-left', props: { heading: p.story, body: p.body, image: images[1] ?? images[0] } };
      const gallery: BpBlock = { type: 'gallery', variant: p.gallery, props: { images: images.map((url) => ({ url })) } };
      const used = new Set<BpBlock>();
      const arranged: BpBlock[] = [];
      for (const type of p.order) {
        if (type === 'story') { arranged.push(story); continue; }
        if (type === 'gallery') { arranged.push(gallery); continue; }
        for (const block of blocks.filter((b) => b.type === type)) { arranged.push(block); used.add(block); }
      }
      // Preserve functional blocks not explicitly positioned by the art direction.
      const remaining = blocks.filter((b) => !used.has(b) && b.type !== 'gallery');
      const tail = arranged.findIndex((b) => b.type === 'cta');
      arranged.splice(tail < 0 ? arranged.length : tail, 0, ...remaining);
      blocks = arranged;
    }
    return { ...page, blocks, pool: page.pool?.map(fill) };
  }) };
}
