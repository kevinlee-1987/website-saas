import type { Metadata } from 'next';
import { IndustryGallery } from '@/components/showcase/IndustryGallery';
import { canonicalFor } from '@/lib/marketing/site-url';

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: '行业示范站',
    description: '浏览五金、个护、箱包、包装、机械和消费电子六个完整示范站，每站可切换三种风格。',
    alternates: { canonical: await canonicalFor('/showcase') },
  };
}
export default function Page() { return <IndustryGallery />; }
