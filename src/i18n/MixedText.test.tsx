// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { MixedText, splitLatinRuns } from "./MixedText.tsx";

afterEach(cleanup);

// Hebrew letters as escapes: only `src/locales/he/**` may hold Hebrew characters.
const HE = "\u05d1\u05d0\u05d5\u05ea";
const HE2 = "\u05d4\u05d8\u05e2\u05d5\u05ea";

describe("splitLatinRuns", () => {
  it("keeps an English sentence with its inner punctuation and full stop as one run", () => {
    const text = `${HE} be: The lake is always calm. ${HE2}`;
    expect(splitLatinRuns(text)).toEqual([
      { text: `${HE} `, latin: false },
      { text: "be: The lake is always calm.", latin: true },
      { text: ` ${HE2}`, latin: false },
    ]);
  });

  it("leaves a sentence-final full stop and commas to the Hebrew text", () => {
    const runs = splitLatinRuns(`${HE} always, never ${HE2} is.`);
    expect(runs.filter((r) => r.latin).map((r) => r.text)).toEqual(["always, never", "is"]);
    expect(runs.at(-1)).toEqual({ text: ".", latin: false });
  });

  it("keeps brackets balanced and splits words joined by a Hebrew prefix", () => {
    const runs = splitLatinRuns(`${HE} (we walk) ${HE2}-so ${HE} s`);
    expect(runs.filter((r) => r.latin).map((r) => r.text)).toEqual(["(we walk)", "so", "s"]);
    expect(runs.map((r) => r.text).join("")).toBe(`${HE} (we walk) ${HE2}-so ${HE} s`);
  });

  it("returns Hebrew-only and English-only text as a single run", () => {
    expect(splitLatinRuns(HE)).toEqual([{ text: HE, latin: false }]);
    expect(splitLatinRuns("going to")).toEqual([{ text: "going to", latin: true }]);
  });
});

describe("MixedText", () => {
  it("isolates every English run left-to-right and keeps the text intact", () => {
    const text = `${HE} be: The lake is always calm. ${HE2} is.`;
    const { container } = render(
      <p dir="rtl">
        <MixedText text={text} />
      </p>,
    );
    const bdis = [...container.querySelectorAll("bdi")];
    expect(bdis.map((b) => b.textContent)).toEqual(["be: The lake is always calm.", "is"]);
    for (const b of bdis) {
      expect(b.getAttribute("dir")).toBe("ltr");
    }
    expect(container.textContent).toBe(text);
  });
});
