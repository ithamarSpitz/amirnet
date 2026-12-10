// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import App from "./App.tsx";
import { t } from "./i18n/index.ts";

afterEach(cleanup);

describe("App shell", () => {
  it("renders an RTL Hebrew main with LTR English content", () => {
    const { container } = render(<App />);
    const main = container.querySelector("main");
    expect(main?.getAttribute("dir")).toBe("rtl");
    expect(main?.getAttribute("lang")).toBe("he");
    expect(container.querySelector("h1")?.textContent).toBe(t("app.title"));
    const en = container.querySelector('[lang="en"][dir="ltr"]');
    expect(en?.textContent).toBe("The journal is waiting for you.");
  });

  it("returns a visible marker for missing keys", () => {
    expect(t("missing.key")).toBe("[[missing.key]]");
  });
});
