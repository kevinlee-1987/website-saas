// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { RowActions } from "./RowActions";

describe("RowActions keyboard navigation", () => {
  it("focuses menu items, supports arrows, and returns focus on Escape", async () => {
    const user = userEvent.setup();
    render(
      <RowActions
        label="客户操作"
        actions={[
          { label: "编辑", onClick: vi.fn() },
          { label: "删除", onClick: vi.fn(), danger: true },
        ]}
      />,
    );

    const trigger = screen.getByRole("button", { name: "客户操作" });
    await user.click(trigger);
    const items = screen.getAllByRole("menuitem");
    expect(items[0]).toHaveFocus();

    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(items[1]).toHaveFocus();
    fireEvent.keyDown(document, { key: "ArrowDown" });
    expect(items[0]).toHaveFocus();
    fireEvent.keyDown(document, { key: "ArrowUp" });
    expect(items[1]).toHaveFocus();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});
