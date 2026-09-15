// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PublishChecklist, publicationHints } from './PublishChecklist';
import type { PageDto } from '@/lib/api';
afterEach(cleanup);
const page:PageDto={id:'home',slug:'home',title:'首页',content:'',renderMode:'blocks',status:'DRAFT'};
describe('publication review is explicit and conservative',()=>{
  it('flags an empty page without claiming links or contacts have been checked',()=>{
    expect(publicationHints(page)).toContain('当前页面没有正文或区块，请先补充内容。');
    render(<PublishChecklist page={page} checked={false} onChange={()=>{}}/>);
    expect(screen.getByText(/不代表已验证联系方式/)).toBeTruthy();
  });
  it('flags reference assets and placeholders',()=>{
    expect(publicationHints({...page,content:'![产品](/showcase/hardware-detail.webp) 联系 example.com'})).toHaveLength(2);
  });
  it('does not treat a bound custom template as empty',()=>{
    expect(publicationHints({...page,renderMode:'custom',customTemplateId:'trusted-template'})).toHaveLength(0);
  });
  it('requires a user action to confirm',()=>{
    const onChange=vi.fn();render(<PublishChecklist page={page} checked={false} onChange={onChange}/>);
    expect((screen.getByRole('checkbox') as HTMLInputElement).checked).toBe(false);expect(onChange).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox'));expect(onChange).toHaveBeenCalledWith(true);
  });
});
