// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebsiteWorkspace } from './WebsiteWorkspace';
const mocks=vi.hoisted(()=>({site:vi.fn(),pages:vi.fn()}));
vi.mock('@/lib/api',()=>({api:{getSite:mocks.site,getPages:mocks.pages}}));
vi.mock('./AutopilotCard',()=>({AutopilotCard:()=> <p>运营已展示</p>}));
vi.mock('./WeeklyDigest',()=>({WeeklyDigest:()=> <p>数据小结</p>}));
afterEach(cleanup);
beforeEach(()=>{mocks.site.mockResolvedValue({name:'测试网站',activeThemeId:'theme',headerNav:[{label:'首页'}]});});
describe('beginner workspace uses real publication state',()=>{
  it('does not mark navigation or draft pages as a published home',async()=>{
    mocks.pages.mockResolvedValue([{slug:'home',status:'DRAFT'}]);render(<WebsiteWorkspace/>);
    expect(await screen.findByRole('link',{name:/检查首页草稿并发布/})).toBeTruthy();
    expect(screen.queryByText('运营已展示')).toBeNull();
  });
  it('does not confuse another published page with the homepage',async()=>{
    mocks.pages.mockResolvedValue([{slug:'about',status:'PUBLISHED'}]);render(<WebsiteWorkspace/>);
    expect(await screen.findByText('建站进行中')).toBeTruthy();
  });
  it('shows unpublished changes and operations after home publication',async()=>{
    mocks.pages.mockResolvedValue([{slug:'home',status:'PUBLISHED',hasUnpublishedChanges:true}]);render(<WebsiteWorkspace/>);
    expect(await screen.findByRole('link',{name:/检查待发布修改/})).toBeTruthy();expect(screen.getByText('运营已展示')).toBeTruthy();
  });
  it('shows a retry state instead of inventing progress on API failure',async()=>{
    mocks.pages.mockRejectedValue(new Error('offline'));render(<WebsiteWorkspace/>);
    expect(await screen.findByRole('alert')).toBeTruthy();expect(screen.queryByText('首页已发布')).toBeNull();
  });
});
