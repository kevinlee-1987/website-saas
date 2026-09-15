// @vitest-environment jsdom
import { useState } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useUnsavedEditor } from './useUnsavedEditor';
const identity = vi.hoisted(() => ({ user: 'user-a', tenant: 'site-a' }));
vi.mock('@/lib/api/session', () => ({ getUser: () => ({ id: identity.user }), getTenantSlug: () => identity.tenant, getSessionKind: () => 'tenant' }));
function Editor({ id = 'page-a', initial = '服务器正文', kind = 'page' as 'page' | 'post' | 'product' }) {
  const [open, setOpen] = useState(true);
  const [value, setValue] = useState({ draft: { id, title: '测试内容', content: initial }, mode: 'markdown', aiCandidate: null });
  const close = useUnsavedEditor(open, value, () => setOpen(false), { kind, onRestore: setValue });
  return <>{close.notice}{open ? <><input aria-label="正文" value={value.draft.content} onChange={e => setValue({ ...value, draft: { ...value.draft, content: e.target.value } })}/><button onClick={() => { close.clear(); setOpen(false); }}>模拟保存成功</button><button onClick={close}>关闭</button></> : <p>编辑器已关闭</p>}</>;
}
const change = (text: string) => { fireEvent.change(screen.getByLabelText('正文'), { target: { value: text } }); act(() => vi.advanceTimersByTime(400)); };
const key = () => localStorage.key(0)!;
beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); identity.user = 'user-a'; identity.tenant = 'site-a'; });
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });
describe('local editor recovery', () => {
  it('offers recovery after remount without automatically replacing server content', () => {
    const first = render(<Editor/>); change('未保存的重要内容'); first.unmount();
    render(<Editor initial="服务器新版本"/>);
    expect(screen.getByLabelText('正文')).toHaveValue('服务器新版本');
    expect(screen.getByText(/服务器内容或编辑初始状态已变化/)).toBeTruthy();
    fireEvent.click(screen.getByText('恢复本机副本'));
    expect(screen.getByLabelText('正文')).toHaveValue('未保存的重要内容');
    const unload = new Event('beforeunload', { cancelable: true }); act(() => window.dispatchEvent(unload)); expect(unload.defaultPrevented).toBe(true);
  });
  it.each(['user', 'tenant', 'entity', 'kind'])('isolates copies by %s', dimension => {
    const first = render(<Editor/>); change('私有草稿'); first.unmount();
    if (dimension === 'user') identity.user = 'user-b';
    if (dimension === 'tenant') identity.tenant = 'site-b';
    render(<Editor id={dimension === 'entity' ? 'page-b' : 'page-a'} kind={dimension === 'kind' ? 'post' : 'page'}/>);
    expect(screen.queryByText('恢复本机副本')).toBeNull();
    expect(screen.getByLabelText('正文')).toHaveValue('服务器正文');
  });
  it('clears backup after confirmed server save and does not recreate it on unload', () => {
    render(<Editor/>); change('编辑内容'); expect(localStorage.length).toBe(1);
    fireEvent.click(screen.getByText('模拟保存成功')); act(() => window.dispatchEvent(new Event('pagehide')));
    expect(localStorage.length).toBe(0);
  });
  it('keeps the copy when close is declined and removes it on explicit discard', () => {
    render(<Editor/>); change('保留我'); const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.click(screen.getByText('关闭')); expect(localStorage.length).toBe(1);
    confirm.mockReturnValue(true); fireEvent.click(screen.getByText('关闭')); expect(localStorage.length).toBe(0);
  });
  it('flushes recent edits on pagehide before debounce fires', () => {
    render(<Editor/>); fireEvent.change(screen.getByLabelText('正文'), { target: { value: '最后一次修改' } });
    act(() => window.dispatchEvent(new Event('pagehide'))); expect(localStorage.getItem(key())).toContain('最后一次修改');
  });
  it('does not silently overwrite another tab copy or erase it on save', () => {
    render(<Editor/>); change('本标签页');
    const storedKey = key(); const copy = JSON.parse(localStorage.getItem(storedKey)!); copy.nonce = 'other-tab'; copy.value = copy.value.replace('本标签页', '其他标签页');
    localStorage.setItem(storedKey, JSON.stringify(copy));
    change('继续修改'); expect(screen.getByText('恢复本机副本')).toBeTruthy(); expect(localStorage.getItem(storedKey)).toContain('其他标签页');
    fireEvent.click(screen.getByText('模拟保存成功')); expect(localStorage.getItem(storedKey)).toContain('其他标签页');
  });
  it('expires copies after seven days', () => {
    const first = render(<Editor/>); change('过期副本'); first.unmount();
    vi.setSystemTime(Date.now() + 8 * 86400000); render(<Editor/>); expect(screen.queryByText('恢复本机副本')).toBeNull();
  });
  it('reports storage failures without blocking typing', () => {
    render(<Editor/>); vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Quota exceeded'); });
    change('仍可编辑'); expect(screen.getByText(/本机备份失败/)).toBeTruthy(); expect(screen.getByLabelText('正文')).toHaveValue('仍可编辑');
  });
  it('removes stale recovery when edits are reverted to the opening value', () => {
    render(<Editor/>); change('临时修改'); change('服务器正文'); expect(localStorage.length).toBe(0);
  });
  it('backs up the last edit when in-app navigation unmounts the editor', () => {
    const editor = render(<Editor/>);
    fireEvent.change(screen.getByLabelText('正文'), { target: { value: '刚刚输入' } });
    editor.unmount(); expect(localStorage.getItem(key())).toContain('刚刚输入');
  });
  it('ignores a corrupt record and resumes backup', () => {
    const first = render(<Editor/>); change('旧副本'); first.unmount(); localStorage.setItem(key(), '{broken');
    render(<Editor/>); expect(screen.queryByText('恢复本机副本')).toBeNull(); change('有效内容'); expect(localStorage.getItem(key())).toContain('有效内容');
  });
});
