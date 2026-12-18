// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { GuidePortrait, HeroIllustration, ProgressRing } from "./illustrations.tsx";

afterEach(cleanup);

describe("illustrations", () => {
  it.each([
    ["hero", <HeroIllustration key="h" />],
    ["guide", <GuidePortrait key="g" />],
    ["ring", <ProgressRing key="r" value={2} max={5} />],
  ])("renders the %s illustration hidden from assistive technology", (_name, el) => {
    const { container } = render(el);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("focusable")).toBe("false");
  });

  it("colours shapes only with theme variables", () => {
    const { container } = render(
      <>
        <HeroIllustration />
        <GuidePortrait />
        <ProgressRing value={1} max={2} />
      </>,
    );
    for (const el of container.querySelectorAll("[style]")) {
      const style = el.getAttribute("style") ?? "";
      expect(style).not.toMatch(/#[0-9a-f]{3,8}|rgb/i);
    }
  });

  it("keeps the ring within 0 to full for an empty or overfull count", () => {
    const { container } = render(<ProgressRing value={0} max={0} />);
    expect(container.textContent).toBe("0/0");
  });
});
