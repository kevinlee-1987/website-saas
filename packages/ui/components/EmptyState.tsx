import * as React from "react";

// 列表/集合为空时的标准占位:虚线框 + 图标 + 标题 + 提示 + 可选动作。
// 从 apps/web PageHeader.tsx 上移到共享包(原处 re-export,引用方无感)。

export interface EmptyStateProps {
  title: string;
  hint?: string;
  action?: React.ReactNode;
  icon?: React.ReactNode;
}

export function EmptyState({ title, hint, action, icon }: EmptyStateProps) {
  return (
    <div className="grid place-items-center rounded-2xl border border-dashed border-border py-16 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-surface-2 text-text-soft">
        {icon ?? (
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
            <rect x="3" y="3" width="18" height="18" rx="3" />
            <path d="M12 8v8M8 12h8" />
          </svg>
        )}
      </div>
      <p className="text-sm font-medium text-text">{title}</p>
      {hint && <p className="mt-1 text-xs text-text-soft">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
