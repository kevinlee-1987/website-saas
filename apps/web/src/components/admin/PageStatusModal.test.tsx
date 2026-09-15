// @vitest-environment jsdom
import { cleanup, render, fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PageStatusModal } from './PageStatusModal';
import type { PageDto } from '@/lib/api';
afterEach(cleanup);
const page:PageDto={id:'a',slug:'home',title:'首页',content:'业务内容',status:'DRAFT',renderMode:'blocks'};
describe('publication requires review and ignores repeat actions while saving',()=>{
  it('cannot publish until the user confirms the saved version',()=>{
    const apply=vi.fn();render(<PageStatusModal page={page} onApply={apply} onClose={()=>{}} busy={false}/>);
    const publish=screen.getByRole('button',{name:/已发布/});expect(publish).toBeDisabled();fireEvent.click(publish);expect(apply).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('checkbox'));expect(publish).not.toBeDisabled();fireEvent.click(publish);expect(apply).toHaveBeenCalledWith(page,'PUBLISHED',undefined);
  });
  it('resets confirmation when reviewing another page and locks actions while busy',()=>{
    const apply=vi.fn();const {rerender}=render(<PageStatusModal page={page} onApply={apply} onClose={()=>{}} busy={false}/>);
    fireEvent.click(screen.getByRole('checkbox'));rerender(<PageStatusModal page={{...page,id:'b'}} onApply={apply} onClose={()=>{}} busy={false}/>);
    expect(screen.getByRole('checkbox')).not.toBeChecked();
    fireEvent.click(screen.getByRole('checkbox'));rerender(<PageStatusModal page={{...page,id:'b'}} onApply={apply} onClose={()=>{}} busy/>);
    expect(screen.getByRole('button',{name:/已发布/})).toBeDisabled();
  });
});
