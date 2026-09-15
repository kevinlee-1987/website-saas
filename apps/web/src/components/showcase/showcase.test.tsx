// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { IndustryGallery } from './IndustryGallery';
import { IndustrySite } from './IndustrySite';
import { ShowcaseBriefImport } from './ShowcaseBriefImport';
import { INDUSTRIES, resolveStyle, starterBrief, demoHref } from '@/lib/showcase/catalog';
import { mediaSrc, API_BASE } from '@/lib/api/config';
import { ShowcaseStart } from './ShowcaseStart';
afterEach(()=>{cleanup();vi.unstubAllGlobals();window.history.replaceState({},'', '/');});
describe('industry showcase visitor journey',()=>{
  it('groups repeated source images without dropping selectable product directions',()=>{
    render(<IndustrySite demo={INDUSTRIES[1]} page="products" style="signature" phone={false}/>);
    const images=Array.from(document.querySelectorAll('main img')).map(x=>x.getAttribute('src'));
    expect(new Set(images).size).toBe(images.length);
    for (const product of INDUSTRIES[1].products) expect(screen.getByRole('link',{name:product.name})).toBeTruthy();
  });
  it('distinguishes template review from AI generation without applying anything',()=>{
    render(<ShowcaseStart demo={INDUSTRIES[1]} style="editorial"/>);
    expect(screen.getByRole('link',{name:/查看后台模板/}).getAttribute('href')).toContain('blueprint%3Dshowcase-beauty');
    expect(screen.getByText(/含 6 个栏目和 8 个参考选型详情/)).toBeTruthy();
    expect(screen.getByRole('link',{name:/进入 AI 建站向导/}).getAttribute('href')).toContain('style%3Deditorial');
    expect(screen.getByText(/不是对案例的原样复制/)).toBeTruthy();
  });
  it('filters complete sites by industry with a useful empty state',()=>{
    render(<IndustryGallery/>);fireEvent.change(screen.getByPlaceholderText('例如：五金、包装'),{target:{value:'包装'}});
    expect(screen.getByRole('heading',{name:'包装 / 印刷'})).toBeTruthy();expect(screen.queryByRole('heading',{name:'五金 / 精密加工'})).toBeNull();
    fireEvent.change(screen.getByPlaceholderText('例如：五金、包装'),{target:{value:'unknown'}});expect(screen.getByRole('status').textContent).toContain('暂未收录');
  });
  it('groups procurement routes and preserves selected style and device in links',()=>{
    render(<IndustrySite demo={INDUSTRIES[0]} page="products" style="editorial" phone/>);
    expect(screen.getByRole('heading',{name:'标准件与装配配套'})).toBeTruthy();
    expect(screen.getByRole('heading',{name:'来图加工与检验协作'})).toBeTruthy();
    const link=screen.getByRole('link',{name:INDUSTRIES[0].products[0].name});
    expect(link.getAttribute('href')).toContain('style=editorial&device=phone');
    fireEvent.click(link);
    expect(link.getAttribute('target')).toBe('_parent');
  });
  it('demo inquiry acknowledges without any network write or local storage',()=>{
    const fetch=vi.fn();vi.stubGlobal('fetch',fetch);const store=vi.spyOn(Storage.prototype,'setItem');
    render(<IndustrySite demo={INDUSTRIES[0]} page="contact" style="signature" phone={false} selectedProduct="fm-1"/>);
    expect((screen.getByRole('combobox') as HTMLSelectElement).value).toBe('fm-1');
    fireEvent.submit(screen.getByRole('button',{name:'体验提交'}).closest('form')!);
    expect(screen.getByRole('status').textContent).toContain('没有发送或存储');expect(fetch).not.toHaveBeenCalled();expect(store).not.toHaveBeenCalled();store.mockRestore();
  });
  it('requires explicit adoption for a whitelisted industry brief',()=>{
    window.history.replaceState({},'', '/admin/ai-generate?showcase=beauty&style=editorial');const adopt=vi.fn();
    render(<ShowcaseBriefImport onAdopt={adopt} disabled={false}/>);expect(adopt).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'将参考方向追加到需求'}));expect(adopt).toHaveBeenCalledWith(starterBrief(INDUSTRIES[1],'editorial'));
    expect(screen.queryByRole('button',{name:'将参考方向追加到需求'})).toBeNull();
  });
  it('keeps demo assets on web origin and tenant uploads on API origin',()=>{
    expect(mediaSrc('/showcase/beauty-serum.webp')).toBe('/showcase/beauty-serum.webp');
    expect(mediaSrc('/uploads/tenant/a.webp')).toBe(`${API_BASE}/uploads/tenant/a.webp`);
    expect(resolveStyle('url(javascript:alert(1))')).toBe('signature');
    expect(demoHref('beauty','products/ml-1','technical')).toBe('/showcase/beauty/products/ml-1?style=technical');
  });
});
