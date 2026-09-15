// @vitest-environment jsdom

import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import Home from "./page";

function serverDocument(): Document {
  return new DOMParser().parseFromString(renderToStaticMarkup(<Home />), "text/html");
}

describe("marketing home progressive enhancement", () => {
  it("keeps the complete hero visible in server-rendered HTML", () => {
    const document = serverDocument();
    const heading = Array.from(document.querySelectorAll("h1")).find((node) =>
      node.textContent?.includes("说清楚你的业务"),
    );
    expect(heading).toBeTruthy();
    expect(heading?.closest(".site-reveal")).toBeNull();
    expect(document.querySelector("a[href='/showcase']")).toBeTruthy();
    expect(document.querySelector("a[href='/showcase']")?.closest(".site-reveal")).toBeNull();
  });

  it("does not render an empty contact destination", () => {
    const document = serverDocument();
    const contactLink = Array.from(
      document.querySelectorAll("#contact a"),
    ).find((node) => /预约一次沟通|查看开通方式/.test(node.textContent ?? ""));
    expect(contactLink?.getAttribute("href")).toBeTruthy();
    expect(contactLink?.getAttribute("href")).not.toBe("mailto:");
  });

  it("does not ship below-the-fold content in a JavaScript-hidden state", () => {
    const document = serverDocument();
    expect(document.querySelectorAll('.site-reveal[data-revealed="false"]')).toHaveLength(0);
  });
});
