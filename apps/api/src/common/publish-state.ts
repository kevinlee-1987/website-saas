import { ConflictException } from '@nestjs/common';

// 内容发布状态合法跃迁 —— Product / Post / Page 共用,单一事实源。
// 关键约束:ARCHIVED 只能回 DRAFT(不可直接 PUBLISHED/SCHEDULED),
// 杜绝已归档内容被"伪定时 + 过去时间"或直跳重新公开。
export const PUBLISH_TRANSITIONS: Record<string, string[]> = {
  DRAFT: ['SCHEDULED', 'PUBLISHED', 'ARCHIVED'],
  SCHEDULED: ['DRAFT', 'PUBLISHED', 'ARCHIVED'],
  PUBLISHED: ['ARCHIVED', 'DRAFT'],
  ARCHIVED: ['DRAFT'],
};

// 校验发布状态跃迁合法性。同状态视为 no-op 放行;非法跃迁抛 409。
export function assertPublishTransition(from: string, to: string): void {
  if (from === to) return;
  const allowed = PUBLISH_TRANSITIONS[from] ?? [];
  if (!allowed.includes(to)) {
    throw new ConflictException(`非法状态跃迁: ${from} -> ${to}`);
  }
}
