// @vitest-environment jsdom
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { OnboardingGate } from './OnboardingGate';
const mock=vi.hoisted(()=>({getSite:vi.fn(),listBlueprints:vi.fn(),listSkins:vi.fn(),applyBlueprint:vi.fn(),enrichBlueprint:vi.fn(),applySkin:vi.fn()}));
vi.mock('@/lib/api',()=>({api:mock}));
vi.mock('@/components/admin/blocks/TemplateThumbnail',()=>({TemplateThumbnail:()=>null}));
afterEach(cleanup);
beforeEach(()=>{localStorage.clear();vi.clearAllMocks();mock.getSite.mockResolvedValue({id:'site',activeThemeId:null});mock.listBlueprints.mockResolvedValue([{key:'hardware',label:'五金行业',defaultSkin:'pro',modules:[],fit:'金属件',preview:[]}]);mock.listSkins.mockResolvedValue([{id:'pro',label:'专业风格',tokens:{primary:'#123456'}}]);mock.applyBlueprint.mockResolvedValue({pagesCreated:2});mock.enrichBlueprint.mockRejectedValue(new Error('额度不足'));});
describe('first site creation keeps partial results visible',()=>{
  it('shows personalization failure and a next step without reapplying the blueprint',async()=>{
    render(<OnboardingGate><p>后台内容</p></OnboardingGate>);
    fireEvent.click(await screen.findByRole('button',{name:/五金行业/}));
    fireEvent.change(screen.getByRole('textbox'),{target:{value:'金属加工业务'}});
    fireEvent.click(screen.getByRole('button',{name:'开始建站'}));
    expect(await screen.findByRole('alert')).toHaveTextContent('AI 个性化未完成');
    expect(screen.getByRole('link',{name:/检查首页草稿/})).toHaveAttribute('href','/admin/pages?guide=home');
    expect(mock.applyBlueprint).toHaveBeenCalledTimes(1);expect(mock.enrichBlueprint).toHaveBeenCalledTimes(1);
  });
  it('supports starting from the template without spending AI credits',async()=>{
    render(<OnboardingGate><p>后台内容</p></OnboardingGate>);
    fireEvent.click(await screen.findByRole('button',{name:/五金行业/}));fireEvent.click(screen.getByRole('button',{name:'开始建站'}));
    expect(await screen.findByText('网站草稿已准备好。')).toBeTruthy();expect(mock.enrichBlueprint).not.toHaveBeenCalled();
    expect(mock.applySkin).not.toHaveBeenCalled();
  });
  it('starts with complete templates and reveals legacy choices explicitly', async () => {
    mock.listBlueprints.mockResolvedValue([{key:'showcase-beauty',label:'完整个护示范包',defaultSkin:'pro',modules:[],preview:[]},{key:'legacy',label:'旧通用模板',defaultSkin:'pro',modules:[],preview:[]}]);
    render(<OnboardingGate><p>后台内容</p></OnboardingGate>);
    expect(await screen.findByRole('button',{name:/完整个护示范包/})).toBeTruthy();
    expect(screen.queryByRole('button',{name:/旧通用模板/})).toBeNull();
    fireEvent.click(screen.getByRole('button',{name:/更多模板/}));
    expect(screen.getByRole('button',{name:/旧通用模板/})).toBeTruthy();
    expect(screen.queryByRole('button',{name:'专业风格'})).toBeNull();
  });
});
