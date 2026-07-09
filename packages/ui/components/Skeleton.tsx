import * as React from "react";
import { cn } from "../lib/cn";

// 骨架占位(加载态)。扫光动效由 apps/web globals.css 的 .ui-shimmer 提供
// (respects prefers-reduced-motion);尺寸由调用方用 className 给定。
//   <Skeleton className="h-4 w-40" />
//   <SkeletonText lines={3} />

export function Skeleton({ className, ...rest }: React.HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden className={cn("ui-shimmer rounded-lg bg-surface-2", className)} {...rest} />;
}

// 多行文本骨架:末行短一截,更像真实段落。
export function SkeletonText({ lines = 3, className }: { lines?: number; className?: string }) {
  return (
    <div aria-hidden className={cn("space-y-2", className)}>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={cn("h-3", i === lines - 1 ? "w-2/3" : "w-full")} />
      ))}
    </div>
  );
}
