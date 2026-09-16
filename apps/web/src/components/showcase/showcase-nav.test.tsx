// @vitest-environment jsdom
//
// 2026-09-16 Kevin 报的问题:从营销站点进「行业案例」后主导航整个消失,
// 案例详情页连回首页的入口都没有 —— 访客一点进案例就走出了营销站,只能按浏览器后退。
// 行业案例是营销站的一部分,不是独立小站:下面这几个页面必须带同一套主导航。
//
// 单独成文件是因为 ShowcaseViewer 用了 useRouter,整份 mock 掉 next/navigation
// 会影响同文件里其他用例。
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/showcase',
}));

import { IndustryGallery } from './IndustryGallery';
import { ShowcaseStart } from './ShowcaseStart';
import { ShowcaseViewer } from './ShowcaseViewer';
import { INDUSTRIES } from '@/lib/showcase/catalog';

afterEach(() => cleanup());

describe('行业案例保留营销站导航', () => {
  it.each([
    ['画廊页', () => <IndustryGallery />],
    ['案例详情页', () => <ShowcaseViewer demo={INDUSTRIES[0]} page="" style="signature" phone={false} />],
    ['参考此风格生成页', () => <ShowcaseStart demo={INDUSTRIES[0]} style="signature" />],
  ])('%s 能直接去定价/博客/帮助/注册，也能回首页', (_label, renderNode) => {
    render(renderNode());
    const nav = screen.getByRole('navigation', { name: '主导航' });
    for (const href of ['/showcase', '/pricing', '/blog', '/help']) {
      expect(nav.querySelector(`a[href="${href}"]`)).toBeTruthy();
    }
    expect(nav.querySelector('a[href="/signup"]')).toBeTruthy();
    // 品牌位回首页 —— 之前案例详情页连这个都没有。
    expect(document.querySelector('a[href="/"]')).toBeTruthy();
  });
});
