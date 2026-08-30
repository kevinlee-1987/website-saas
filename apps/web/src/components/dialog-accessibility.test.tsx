// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Drawer, Modal } from "@site-builder/ui";

type DialogComponent = typeof Modal | typeof Drawer;

function Harness({ Component }: { Component: DialogComponent }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        打开面板
      </button>
      <Component open={open} onClose={() => setOpen(false)} title="编辑网站">
        <button type="button">保存</button>
      </Component>
    </>
  );
}

describe.each([
  ["Modal", Modal],
  ["Drawer", Drawer],
] as const)("%s accessibility", (_name, Component) => {
  it("names the dialog, traps focus, and restores focus after Escape", async () => {
    const user = userEvent.setup();
    render(<Harness Component={Component} />);

    const opener = screen.getByRole("button", { name: "打开面板" });
    await user.click(opener);

    const dialog = screen.getByRole("dialog", { name: "编辑网站" });
    const close = screen.getByRole("button", { name: "关闭" });
    const save = screen.getByRole("button", { name: "保存" });
    expect(dialog).toHaveFocus();

    save.focus();
    fireEvent.keyDown(document, { key: "Tab" });
    expect(close).toHaveFocus();

    close.focus();
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(save).toHaveFocus();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});
