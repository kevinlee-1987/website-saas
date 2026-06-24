"use client";

import { useState } from "react";
import { Button, Input, Field, Modal } from "@site-builder/ui";
import { api } from "@/lib/api";
import { Toast } from "@/components/admin/Toast";
import { useToast } from "@/components/admin/useToast";

// Self-service change-password entry, shared by the tenant and platform Topbars.
// POST /auth/change-password works for any authed principal (tenant or platform),
// so one component covers both. Old-password-wrong surfaces as a 401 message.
export function ChangePasswordButton() {
  const [open, setOpen] = useState(false);
  const [oldPassword, setOld] = useState("");
  const [newPassword, setNew] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { toast, flash } = useToast();

  function close() {
    if (submitting) return;
    setOpen(false);
    setOld("");
    setNew("");
    setConfirm("");
  }

  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (newPassword.length < 10) {
      flash("新密码至少 10 位", "err");
      return;
    }
    if (newPassword !== confirm) {
      flash("两次输入的新密码不一致", "err");
      return;
    }
    setSubmitting(true);
    try {
      await api.changePassword({ oldPassword, newPassword });
      flash("密码已修改，下次登录请用新密码");
      setOpen(false);
      setOld("");
      setNew("");
      setConfirm("");
    } catch (err) {
      // 401 旧密码错误 -> surface backend message verbatim.
      flash(err instanceof Error ? err.message : "修改失败", "err");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      <Toast toast={toast} />
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        修改密码
      </Button>

      <Modal
        open={open}
        onClose={close}
        title="修改密码"
        description="验证旧密码后设置新密码，新密码至少 10 位。"
        size="md"
      >
        <form onSubmit={submit} className="space-y-4">
          <Field label="当前密码" htmlFor="cp-old">
            <Input
              id="cp-old"
              type="password"
              value={oldPassword}
              onChange={(e) => setOld(e.target.value)}
              autoComplete="current-password"
              required
            />
          </Field>
          <Field label="新密码" htmlFor="cp-new">
            <Input
              id="cp-new"
              type="password"
              value={newPassword}
              onChange={(e) => setNew(e.target.value)}
              autoComplete="new-password"
              minLength={10}
              placeholder="至少 10 位"
              required
            />
          </Field>
          <Field label="确认新密码" htmlFor="cp-confirm">
            <Input
              id="cp-confirm"
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              autoComplete="new-password"
              minLength={10}
              required
            />
          </Field>

          <div className="flex justify-end gap-3 pt-2">
            <Button type="button" variant="secondary" size="sm" disabled={submitting} onClick={close}>
              取消
            </Button>
            <Button type="submit" size="sm" loading={submitting}>
              确认修改
            </Button>
          </div>
        </form>
      </Modal>
    </>
  );
}
