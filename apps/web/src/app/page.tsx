import type { Metadata } from 'next';
import { BuilderHome } from '@/components/marketing/BuilderHome';
export const metadata: Metadata = { title: 'Site Builder Studio — 从行业样式开始，创建你的企业网站', description: '浏览行业成品，使用 AI 整理网站草稿，替换产品和素材，预览确认后发布。面向第一次建站的企业用户。' };
export default function Home() { return <BuilderHome />; }
