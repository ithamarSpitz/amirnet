import { describe, expect, it } from "vitest";
import type { ContentItem, ContentPack } from "./schema";
import { validateContent } from "./validate";

const OPTS = { minFamiliesPerSenseAndType: 8 };
const SENSES = ["s1", "s2"];
const TYPES = ["recall", "comprehension"] as const;

function item(over: Partial<ContentItem> & { id: string }): ContentItem {
  return {
    version: 1,
    familyId: `fam-${over.id}`,
    senseIds: ["s1"],
    evidenceType: "recall",
    prompt: "Choose the meaning.",
    acceptedAnswers: ["answer"],
    licence: { source: "own", licence: "CC0", attribution: "AmirNet" },
    ...over,
  };
}

function validPack(): ContentPack {
  const items: ContentItem[] = [];
  for (const s of SENSES) {
    for (const t of TYPES) {
      for (let f = 0; f < 8; f++) {
        const id = `${s}-${t}-${f}`;
        items.push(item({ id, senseIds: [s], evidenceType: t }));
      }
    }
  }
  return { packId: "p", mandatorySenseIds: SENSES, items };
}

const codes = (p: ContentPack) => validateContent(p, OPTS).map((x) => x.code);

describe("validateContent", () => {
  it("accepts a well-formed pack", () => {
    expect(validateContent(validPack(), OPTS)).toEqual([]);
  });

  it("reports one too_few_families when a family is removed", () => {
    const pack = validPack();
    pack.items = pack.items.filter((i) => i.id !== "s2-comprehension-0");
    const result = validateContent(pack, OPTS);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({ code: "too_few_families", senseId: "s2" });
    expect(result[0]?.message).toContain("comprehension");
  });

  it("reports duplicate ids and missing licence", () => {
    const pack = validPack();
    const first = pack.items[0] as ContentItem;
    const second = pack.items[1] as ContentItem;
    second.id = first.id;
    const third = pack.items[2] as ContentItem;
    third.licence = { ...third.licence, attribution: "  " };
    const c = codes(pack);
    expect(c).toContain("duplicate_item_id");
    expect(c).toContain("missing_licence");
  });

  it("reports Hebrew in accepted answers", () => {
    const pack = validPack();
    (pack.items[0] as ContentItem).acceptedAnswers = ["a" + String.fromCodePoint(0x05e9)];
    expect(codes(pack)).toContain("hebrew_in_item");
  });

  it("reports unknown senses and families spanning types", () => {
    const pack = validPack();
    (pack.items[0] as ContentItem).senseIds = ["s1", "zzz"];
    (pack.items[1] as ContentItem).familyId = "shared";
    pack.items.push(item({ id: "x", familyId: "shared", evidenceType: "comprehension" }));
    const result = validateContent(pack, OPTS);
    expect(result.find((p) => p.code === "unknown_sense")).toMatchObject({
      itemId: pack.items[0]?.id,
      senseId: "zzz",
    });
    expect(result.some((p) => p.code === "family_spans_types")).toBe(true);
  });

  it("reports other item-level problems and sorts results", () => {
    const pack = validPack();
    const a = pack.items[0] as ContentItem;
    a.version = 0;
    a.prompt = " ";
    a.acceptedAnswers = [" "];
    a.senseIds = [];
    const c = codes(pack);
    for (const code of ["bad_version", "empty_prompt", "no_accepted_answers", "no_senses"]) {
      expect(c).toContain(code);
    }
    expect(c).toEqual([...c].sort());
  });
});
