export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-0.5">
        <h2 className="text-2xl font-semibold leading-snug text-text">{title}</h2>
        {subtitle && <p className="text-sm text-text-soft">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-3">{actions}</div>}
    </div>
  );
}

export function Spinner() {
  return (
    <div className="grid h-64 place-items-center">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-border border-t-brand" />
    </div>
  );
}

// EmptyState 已上移到共享 UI 包;此处 re-export 保持既有页面的引用路径不变。
export { EmptyState } from "@site-builder/ui";
