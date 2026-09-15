"use client";
import { useEffect, useState } from 'react';
import { Modal, Badge, Field, Input, Button } from '@site-builder/ui';
import type { PageDto, PublishStatus } from '@/lib/api';
import { PUBLISH_LABEL, PUBLISH_TONE, PUBLISH_TRANSITIONS } from './status';
import { PublishChecklist } from './PublishChecklist';

export function PageStatusModal({
  page,
  onClose,
  onApply,
  busy,
}: {
  page: PageDto | null;
  onClose: () => void;
  onApply: (p: PageDto, status: PublishStatus, publishAt?: string) => void;
  busy: boolean;
}) {
  const [publishAt, setPublishAt] = useState("");
  const [checked, setChecked] = useState(false);
  useEffect(() => setChecked(false), [page]);
  useEffect(() => setPublishAt(""), [page]);
  if (!page) return null;
  const targets = PUBLISH_TRANSITIONS[page.status];
  return (
    <Modal open={!!page} onClose={onClose} title="发布检查与状态" description={page.title}>
      <div className="space-y-4">
        <p className="text-sm text-text-soft">
          当前：<Badge tone={PUBLISH_TONE[page.status]}>{PUBLISH_LABEL[page.status]}</Badge>
        </p>
        {(targets.includes('PUBLISHED') || targets.includes('SCHEDULED')) && <PublishChecklist page={page} checked={checked} onChange={setChecked}/>}
        {targets.includes("SCHEDULED") && (
          <Field label="定时发布时间" hint="切到「定时」时必填">
            <Input type="datetime-local" value={publishAt} onChange={(e) => setPublishAt(e.target.value)} />
          </Field>
        )}
        <div className="flex flex-wrap gap-2">
          {targets.map((t) => (
            <Button
              key={t}
              size="sm"
              variant={t === "ARCHIVED" ? "danger" : "primary"}
              disabled={busy || (t === "SCHEDULED" && (!publishAt || !checked)) || (t === 'PUBLISHED' && !checked)}
              onClick={() => onApply(page, t, t === "SCHEDULED" ? new Date(publishAt).toISOString() : undefined)}
            >
              {t === "PUBLISHED" && page.status === "PUBLISHED" ? "重新发布" : `→ ${PUBLISH_LABEL[t]}`}
            </Button>
          ))}
        </div>
      </div>
    </Modal>
  );
}
