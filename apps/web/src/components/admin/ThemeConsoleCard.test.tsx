// @vitest-environment jsdom
import { useState } from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemeConsoleCard } from './ThemeConsoleCard';
import type { ThemeConfigDto } from '@/lib/api';
const mock = vi.hoisted(() => ({ listSkins: vi.fn(), updateTheme: vi.fn() }));
vi.mock('@/lib/api', async importOriginal => ({ ...await importOriginal<object>(), api: mock }));
const theme: ThemeConfigDto = { id:'theme-a', name:'原样式', templateKey:'showcase-beauty', tokens:{primary:'#123456',bg:'#ffffff'}, version:1, isDefault:true };
const preview = vi.fn(); const error = vi.fn();
function Console() { const [active,setActive] = useState(theme); return <ThemeConsoleCard activeTheme={active} onSaved={setActive} onPreview={preview} onError={error}/>; }
beforeEach(() => {
  vi.clearAllMocks();
  mock.listSkins.mockResolvedValue([{id:'warm',label:'温暖预设',tokens:{primary:'#765432',bg:'#eeeeee'},layout:{navLayout:'center',heroLayout:'minimal',cardLayout:'soft'}}]);
  mock.updateTheme.mockImplementation(async (id, dto) => ({...theme,id,tokens:dto.tokens}));
});
describe('appearance presets', () => {
  it('previews a preset without saving or rewriting page blocks, then cancels', async () => {
    render(<Console/>); fireEvent.click(screen.getByText('高级外观设置：整体风格与布局'));
    fireEvent.click(await screen.findByRole('button',{name:'温暖预设'}));
    expect(preview).toHaveBeenLastCalledWith(expect.objectContaining({primary:'#765432'}));
    expect(mock.updateTheme).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button',{name:'取消预览'}));
    expect(preview).toHaveBeenLastCalledWith(expect.objectContaining({primary:'#123456'}));
  });
  it('restores the exact tokens from before the last successful save', async () => {
    render(<Console/>); fireEvent.click(screen.getByText('高级外观设置：整体风格与布局'));
    fireEvent.click(await screen.findByRole('button',{name:'温暖预设'}));
    fireEvent.click(screen.getByRole('button',{name:'保存外观'}));
    fireEvent.click(await screen.findByRole('button',{name:'恢复上次保存前外观'}));
    await waitFor(() => expect(mock.updateTheme).toHaveBeenLastCalledWith('theme-a',{tokens:theme.tokens}));
  });
});
