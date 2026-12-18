import { describe, expect, it } from "vitest";
import {
  PATTERN_CATEGORIES,
  SPELLING_CATEGORIES,
  classifySpelling,
  patternApplies,
  type SpellingCategory,
} from "./spelling";

type Expected = null | "unrelated" | { cats: SpellingCategory[]; typo: boolean };

const sp = (cats: SpellingCategory[], typo = false): Expected => ({ cats, typo });

const CASES: [string, string[], string, Expected][] = [
  ["correct answer", ["receive"], "receive", null],
  ["correct after normalising", ["receive"], "  Receive. ", null],
  ["correct second accepted", ["color", "colour"], "colour", null],
  ["double_missing", ["occurred"], "ocurred", sp(["double_missing"])],
  ["double_missing vowels", ["need"], "ned", sp(["double_missing"])],
  ["double_missing twice", ["accommodate"], "acomodate", sp(["double_missing"])],
  ["double_extra", ["begin"], "beggin", sp(["double_extra"])],
  ["double_extra 2", ["definite"], "deffinite", sp(["double_extra"])],
  ["ie_ei", ["receive"], "recieve", sp(["ie_ei"])],
  ["ei_ie", ["friend"], "freind", sp(["ie_ei"])],
  ["vowel substitution", ["separate"], "seperate", sp(["vowel"])],
  ["vowel substitution 2", ["definitely"], "definately", sp(["vowel"])],
  ["vowel i/o", ["opposite"], "oppasite", sp(["vowel"])],
  ["vowel u/i", ["minute"], "minite", sp(["vowel"])],
  ["vowel y/u", ["gym"], "gum", sp(["vowel"])],
  ["vowel left out", ["family"], "famly", sp(["vowel"])],
  ["vowel group left out", ["beautiful"], "butiful", sp(["vowel"])],
  ["vowel group replaced", ["bread"], "breed", sp(["vowel"])],
  ["silent k", ["knife"], "nife", sp(["silent_letter"])],
  ["silent w", ["wrong"], "rong", sp(["silent_letter"])],
  ["silent b", ["climb"], "clim", sp(["silent_letter"])],
  ["silent b in bt", ["doubt"], "dout", sp(["silent_letter"])],
  ["silent t in stle", ["castle"], "casle", sp(["silent_letter"])],
  ["silent gh", ["night"], "nit", sp(["silent_letter"])],
  ["silent h in wh", ["what"], "wat", sp(["silent_letter"])],
  ["silent final e", ["name"], "nam", sp(["silent_letter"])],
  ["silent initial h", ["hour"], "our", sp(["silent_letter"])],
  ["silent k wrongly added", ["nock"], "knock", sp(["silent_letter"])],
  ["extra b after silent b is double_extra", ["lamb"], "lambb", sp(["double_extra"])],
  ["silent final e wrongly added", ["pet"], "pete", sp(["silent_letter"])],
  ["suffix tion/sion", ["station"], "stasion", sp(["ending_suffix"])],
  ["suffix able/ible", ["terrible"], "terrable", sp(["ending_suffix"])],
  ["suffix ance/ence", ["importance"], "importence", sp(["ending_suffix"])],
  ["suffix er/or", ["doctor"], "docter", sp(["ending_suffix"])],
  ["suffix ful/full", ["careful"], "carefull", sp(["ending_suffix"])],
  ["suffix ous/us", ["famous"], "famus", sp(["ending_suffix"])],
  ["suffix ise/ize", ["realise"], "realize", sp(["ending_suffix"])],
  ["consonant ph/f", ["phone"], "fone", sp(["consonant_sound"])],
  ["consonant c/s", ["city"], "sity", sp(["consonant_sound"])],
  ["consonant s/z", ["busy"], "buzy", sp(["consonant_sound"])],
  ["consonant ck/k", ["back"], "bak", sp(["consonant_sound"])],
  ["consonant gh/f", ["tough"], "touf", sp(["consonant_sound"])],
  ["consonant tch/ch", ["catch"], "cach", sp(["consonant_sound"])],
  ["consonant x/ks", ["box"], "boks", sp(["consonant_sound"])],
  ["phonetic: two sound categories", ["wrong"], "rang", sp(["vowel", "silent_letter", "phonetic"])],
  ["phonetic: vowel and double", ["accommodate"], "acomadate", sp(["double_missing", "vowel", "phonetic"])],
  ["tied alignment: tomorrow", ["tomorrow"], "tommorow", sp(["double_missing", "double_extra", "phonetic"])],
  ["tied alignment: necessary", ["necessary"], "neccesary", sp(["double_missing", "double_extra", "phonetic"])],
  ["tied alignment: professor", ["professor"], "proffesor", sp(["double_missing", "double_extra", "phonetic"])],
  ["tied alignment: recommend", ["recommend"], "reccomend", sp(["double_missing", "double_extra", "phonetic"])],
  ["adjacent edits: c/s next to i/e", ["city"], "sety", sp(["vowel", "consonant_sound", "phonetic"])],
  ["adjacent edits: c/k next to i/e", ["city"], "kety", sp(["vowel", "consonant_sound", "phonetic"])],
  ["adjacent edits: u/a next to s/z", ["busy"], "bazy", sp(["vowel", "consonant_sound", "phonetic"])],
  ["adjacent edits: ph/f next to o/a", ["photograph"], "fatograph", sp(["vowel", "consonant_sound", "phonetic"])],
  ["adjacent edits: ph/f next to a/e", ["elephant"], "elefent", sp(["vowel", "consonant_sound", "phonetic"])],
  ["adjacent edits: a/o next to missing double l", ["football"], "footbol", sp(["double_missing", "vowel", "phonetic"])],
  ["transposition typo", ["because"], "becuase", sp(["transposition"], true)],
  ["transposition typo 2", ["friend"], "firend", sp(["transposition"], true)],
  ["keyboard slip typo", ["street"], "streer", sp(["keyboard_slip"], true)],
  ["keyboard slip extra letter", ["table"], "tabnle", sp(["keyboard_slip"], true)],
  ["vowel replaced by neighbouring consonant key", ["rain"], "rsin", sp(["keyboard_slip"], true)],
  ["two slips are not a typo", ["street"], "sgreer", sp(["keyboard_slip"])],
  ["two transpositions are not a typo", ["because"], "becuaes", sp(["transposition"])],
  ["vowel replaced by far consonant", ["rain"], "rpin", sp(["other"])],
  ["other", ["window"], "windot", sp(["other"])],
  ["multiple accepted, closest used", ["color", "colour"], "colur", sp(["vowel"])],
  // Cut-off is max(2, floor(0.4 * length)): 2 for "school" (6 letters), 4 for
  // "basketball" (10 letters), so a constant 2 would fail the 4-edit case.
  ["unrelated: short word, 2 edits (at cut-off) is spelling", ["school"], "scoot", sp(["other"])],
  ["unrelated: short word, 3 edits (just over) is unrelated", ["school"], "skoot", "unrelated"],
  ["unrelated: far beyond cut-off", ["school"], "sky", "unrelated"],
  [
    "unrelated: 10-letter word, 4 edits (at cut-off) is spelling",
    ["basketball"],
    "bazkitbol",
    sp(["double_missing", "vowel", "consonant_sound", "phonetic"]),
  ],
  ["unrelated: 10-letter word, 5 edits (just over) is unrelated", ["basketball"], "pazkitbol", "unrelated"],
  ["unrelated: empty", ["school"], "", "unrelated"],
  ["unrelated: short word beyond 2", ["dog"], "xyz", "unrelated"],
  ["unrelated: another word", ["happy"], "table", "unrelated"],
];

describe("classifySpelling table", () => {
  it("has at least 40 cases", () => {
    expect(CASES.length).toBeGreaterThanOrEqual(40);
  });

  for (const [name, accepted, answer, expected] of CASES) {
    it(name, () => {
      const got = classifySpelling(accepted, answer);
      if (expected === null) expect(got).toBeNull();
      else if (expected === "unrelated") expect(got).toEqual({ kind: "unrelated" });
      else expect(got).toEqual({ kind: "spelling", categories: expected.cats, typo: expected.typo });
    });
  }

  it("never marks a one-edit sound error as a typo", () => {
    expect(classifySpelling(["occurred"], "ocurred")).toMatchObject({ typo: false });
  });

  it("is deterministic and keeps category order", () => {
    const a = classifySpelling(["accommodate"], "acomadate");
    const b = classifySpelling(["accommodate"], "acomadate");
    expect(a).toEqual(b);
    if (a?.kind === "spelling") {
      const order = a.categories.map((c) => SPELLING_CATEGORIES.indexOf(c));
      expect(order).toEqual([...order].sort((x, y) => x - y));
      expect(new Set(a.categories).size).toBe(a.categories.length);
    }
  });

  it("does not return the answer text", () => {
    expect(JSON.stringify(classifySpelling(["receive"], "recieve"))).not.toContain("recieve");
  });
});

describe("patternApplies", () => {
  it("double_missing needs a doubled letter", () => {
    expect(patternApplies("double_missing", "occurred")).toBe(true);
    expect(patternApplies("double_missing", "separate")).toBe(false);
  });
  it("double_extra needs a single consonant", () => {
    expect(patternApplies("double_extra", "begin")).toBe(true);
    expect(patternApplies("double_extra", "ee")).toBe(false);
    expect(patternApplies("double_extra", "bell")).toBe(true);
  });
  it("ie_ei needs ie or ei", () => {
    expect(patternApplies("ie_ei", "receive")).toBe(true);
    expect(patternApplies("ie_ei", "friend")).toBe(true);
    expect(patternApplies("ie_ei", "table")).toBe(false);
  });
  it("silent_letter", () => {
    expect(patternApplies("silent_letter", "knife")).toBe(true);
    expect(patternApplies("silent_letter", "climb")).toBe(true);
    expect(patternApplies("silent_letter", "nock")).toBe(true);
    expect(patternApplies("silent_letter", "idea")).toBe(false);
  });
  it("ending_suffix", () => {
    expect(patternApplies("ending_suffix", "station")).toBe(true);
    expect(patternApplies("ending_suffix", "dog")).toBe(false);
    expect(patternApplies("ending_suffix", "er")).toBe(false);
  });
  it("consonant_sound", () => {
    expect(patternApplies("consonant_sound", "phone")).toBe(true);
    expect(patternApplies("consonant_sound", "mad")).toBe(false);
  });
  it("vowel and phonetic apply to words with a vowel", () => {
    expect(patternApplies("vowel", "cat")).toBe(true);
    expect(patternApplies("phonetic", "cat")).toBe(true);
    expect(patternApplies("vowel", "hmm")).toBe(false);
    expect(patternApplies("phonetic", "hmm")).toBe(false);
  });
  it("non-pattern categories are always false", () => {
    for (const c of ["transposition", "keyboard_slip", "other"] as const) {
      expect(patternApplies(c, "receive")).toBe(false);
    }
  });
  it("pattern categories are the first eight", () => {
    expect([...PATTERN_CATEGORIES]).toEqual(SPELLING_CATEGORIES.slice(0, 8));
  });
  it("is consistent with every table case", () => {
    for (const [, accepted, answer, expected] of CASES) {
      const got = classifySpelling(accepted, answer);
      if (got?.kind !== "spelling") continue;
      for (const c of got.categories) {
        if (!PATTERN_CATEGORIES.includes(c)) continue;
        const ok = accepted.some((w) => patternApplies(c, w));
        expect(ok, `${c} for ${accepted[0]} -> ${expected === null ? "" : "case"}`).toBe(true);
      }
    }
  });
});
