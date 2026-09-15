// @vitest-environment jsdom
import { useState } from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { AiContentDraft } from "./AiContentDraft";
import { useUnsavedEditor } from "./useUnsavedEditor";
import { PUBLISH_TRANSITIONS } from "./status";

describe("publication controls", () => {
  it("supports live republish and requires archived content to return to draft", () => {
    expect(PUBLISH_TRANSITIONS.PUBLISHED).toContain("PUBLISHED");
    expect(PUBLISH_TRANSITIONS.ARCHIVED).toEqual(["DRAFT"]);
  });
});
describe("AI candidate", () => {
  it("cannot apply incomplete streaming content and offers explicit accept/discard after completion", () => {
    const accept = vi.fn(); const discard = vi.fn();
    const { rerender } = render(<AiContentDraft value="候选" busy onAccept={accept} onDiscard={discard} />);
    fireEvent.click(screen.getByText("采用正文")); expect(accept).not.toHaveBeenCalled();
    rerender(<AiContentDraft value="候选" busy={false} onAccept={accept} onDiscard={discard} />);
    fireEvent.click(screen.getByText("丢弃候选")); expect(discard).toHaveBeenCalledOnce(); expect(accept).not.toHaveBeenCalled();
  });
});
function Editor() {
  const [value, setValue] = useState("原文");
  const [open, setOpen] = useState(true);
  const close = useUnsavedEditor(open, value, () => setOpen(false));
  return open ? <><input aria-label="正文" value={value} onChange={(e) => setValue(e.target.value)} /><button onClick={close}>关闭编辑</button></> : <p>已关闭</p>;
}
describe("unsaved editor", () => {
  it("keeps edits when discard is declined and warns on unload", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    render(<Editor />);
    fireEvent.change(screen.getByLabelText("正文"), { target: { value: "重要修改" } });
    fireEvent.click(screen.getByText("关闭编辑"));
    expect(screen.getByLabelText("正文")).toHaveValue("重要修改");
    const event = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(event); expect(event.defaultPrevented).toBe(true);
    confirm.mockRestore();
  });
});
