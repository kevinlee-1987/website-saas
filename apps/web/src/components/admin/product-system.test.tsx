// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { Button, Field, Input } from '@site-builder/ui';
import { Toast } from './Toast';
describe('product interface semantics', () => {
  it('associates field labels, hint and error with the control', () => {
    render(<Field label="公司名称" hint="填写对外名称" error="请填写公司名称"><Input/></Field>);
    const input = screen.getByLabelText('公司名称');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAccessibleDescription('填写对外名称 请填写公司名称');
  });
  it('preserves explicit input identifiers', () => {
    render(<Field label="邮箱"><Input id="company-email"/></Field>);
    expect(screen.getByLabelText('邮箱')).toHaveAttribute('id', 'company-email');
  });
  it('announces loading and blocks repeated actions', () => {
    const click = vi.fn(); render(<Button loading onClick={click}>保存</Button>);
    const button = screen.getByRole('button', { name: '保存' });
    expect(button).toBeDisabled(); expect(button).toHaveAttribute('aria-busy', 'true');
  });
  it('distinguishes success and failure feedback', () => {
    const { rerender } = render(<Toast toast={{ msg: '已保存', tone: 'ok' }}/>);
    expect(screen.getByRole('status')).toHaveAttribute('data-tone', 'success');
    rerender(<Toast toast={{ msg: '保存失败', tone: 'err' }}/>);
    expect(screen.getByRole('alert')).toHaveAttribute('data-tone', 'danger');
  });
});
