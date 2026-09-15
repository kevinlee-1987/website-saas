import type { Metadata } from 'next';
import { IndustryGallery } from '@/components/showcase/IndustryGallery';
export const metadata: Metadata = { title: '行业示范站 | Site Builder Studio', description:'浏览五金、个护、箱包、包装、机械和消费电子完整示范站，体验不同风格。' };
export default function Page() { return <IndustryGallery />; }
