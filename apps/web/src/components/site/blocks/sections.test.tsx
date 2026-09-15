// @vitest-environment jsdom

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CtaBlock } from "./sections";

describe("CtaBlock", () => {
  it("renders the configured image in the split-image variant", () => {
    const { container } = render(
      <CtaBlock
        heading="Request a sample"
        image="/showcase/seed-oem-guide.webp"
        variant="split-image"
      />,
    );

    expect(container.querySelector("img")).toHaveAttribute(
      "src",
      "/showcase/seed-oem-guide.webp",
    );
  });
});
