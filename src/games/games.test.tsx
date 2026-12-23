// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ChoiceExercise, MatchExercise, TypedExercise } from "../content/exercise";
import { t } from "../i18n/index.ts";
import { GameShell, type GameResult } from "./GameShell.tsx";
import { shuffledOrder } from "./shuffle.ts";

afterEach(cleanup);

const base = {
  version: 1,
  familyId: "f",
  evidenceType: "comprehension" as const,
  licence: { source: "s", licence: "l", attribution: "a" },
};
const cafe: ChoiceExercise = {
  ...base, id: "c1", kind: "choice", template: "cafe", skill: "vocabulary", senseIds: ["s1"],
  passage: null, prompt: "Pick brave", options: ["afraid", "brave"], correctIndex: 1, evidence: null,
};
const archive: ChoiceExercise = {
  ...cafe, id: "a1", template: "archive", skill: "reading",
  passage: "The old clerk kept the ledger.", prompt: "Who kept it?", options: ["clerk", "baker"],
  correctIndex: 0, evidence: { start: 4, end: 13 },
};
const suitcase: MatchExercise = {
  ...base, id: "m1", kind: "match", template: "suitcase", skill: "vocabulary", senseIds: ["s1", "s2"],
  pairs: [{ english: "cat", senseId: "s1" }, { english: "dog", senseId: "s2" }],
};
const factory: TypedExercise = {
  ...base, id: "w1", kind: "typed", template: "word_factory", skill: "vocabulary", senseIds: ["s1"],
  evidenceType: "recall", prompt: "Type cat", acceptedAnswers: ["cat"],
};

function setup(ex: ChoiceExercise | MatchExercise | TypedExercise, over: Record<string, unknown> = {}) {
  const props = {
    exercise: ex,
    askConfidence: false,
    glossFor: (id: string) => `gloss-${id}`,
    explanations: null,
    onResult: vi.fn<(r: GameResult) => Promise<void>>(async () => {}),
    onFinish: vi.fn(),
    onExit: vi.fn(),
    ...over,
  };
  const view = render(<GameShell {...props} />);
  fireEvent.click(screen.getByText(t("games.start")));
  return { props, ...view };
}

describe("GameShell", () => {
  it("asks confidence before feedback and reports it", async () => {
    const { props } = setup(cafe, { askConfidence: true });
    fireEvent.click(screen.getByText("brave"));
    expect(screen.getByText(t("games.confidence.question"))).toBeTruthy();
    expect(screen.queryByText(t("games.feedback.correct"))).toBeNull();
    fireEvent.click(screen.getByText(t("games.confidence.hesitated")));
    await screen.findByText(t("games.feedback.correct"));
    expect(props.onResult).toHaveBeenCalledWith({
      response: { kind: "choice", index: 1 }, outcome: "correct", confidence: "hesitated", aided: false,
    });
  });

  it("withholds feedback until saved and retries identically", async () => {
    const onResult = vi.fn().mockRejectedValueOnce(new Error("x")).mockResolvedValueOnce(undefined);
    setup(cafe, { onResult });
    fireEvent.click(screen.getByText("afraid"));
    await screen.findByText(t("games.error"));
    expect(screen.queryByText(t("games.feedback.incorrect"))).toBeNull();
    fireEvent.click(screen.getByText(t("games.retry")));
    await screen.findByText(t("games.feedback.incorrect"));
    expect(onResult).toHaveBeenCalledTimes(2);
    expect(onResult.mock.calls[1]).toEqual(onResult.mock.calls[0]);
  });

  it("does not show feedback while saving", async () => {
    let done: () => void = () => {};
    const onResult = vi.fn(() => new Promise<void>((r) => { done = r; }));
    setup(cafe, { onResult });
    fireEvent.click(screen.getByText("brave"));
    expect(screen.getByText(t("games.saving"))).toBeTruthy();
    expect(screen.queryByText(t("games.feedback.correct"))).toBeNull();
    done();
    await screen.findByText(t("games.feedback.correct"));
  });

  it("grades a swapped suitcase pair incorrect", async () => {
    const { props } = setup(suitcase);
    const catWord = screen.getByText("cat");
    const catButton = catWord.closest("button");
    expect(catWord.getAttribute("lang")).toBe("en");
    expect(catWord.getAttribute("dir")).toBe("ltr");
    expect(catButton?.hasAttribute("lang")).toBe(false);
    fireEvent.click(catButton as HTMLButtonElement);
    fireEvent.click(screen.getByText("gloss-s2"));
    expect(catButton?.textContent).toContain(t("games.match.paired"));
    expect(catWord.textContent).toBe("cat");
    fireEvent.click(screen.getByText("dog"));
    fireEvent.click(screen.getByText("gloss-s1"));
    await waitFor(() => expect(props.onResult).toHaveBeenCalled());
    expect(props.onResult.mock.calls[0]?.[0]).toMatchObject({ outcome: "incorrect" });
  });

  it("submits typed text", async () => {
    const { props } = setup(factory);
    fireEvent.change(screen.getByLabelText(t("games.typed.label")), { target: { value: "Cat" } });
    fireEvent.click(screen.getByText(t("games.typed.submit")));
    await screen.findByText(t("games.feedback.correct"));
    expect(props.onResult.mock.calls[0]?.[0]).toMatchObject({
      response: { kind: "typed", text: "Cat" }, outcome: "correct",
    });
  });

  it("marks the archive evidence and shows the chosen explanation", async () => {
    const { container } = setup(archive, { explanations: ["he-because", "he-no"] });
    fireEvent.click(screen.getByText("clerk"));
    await screen.findByText(t("games.feedback.correct"));
    expect(container.querySelector("mark")?.textContent).toBe("old clerk");
    const expl = screen.getByText("he-because");
    expect(expl.getAttribute("lang")).toBe("he");
    expect(expl.getAttribute("dir")).toBe("rtl");
  });

  it("picks the view by template, not kind", () => {
    const mismatched = { ...factory, template: "cafe" } as TypedExercise;
    setup(mismatched);
    expect(screen.getByText(t("games.unsupported"))).toBeTruthy();
    expect(screen.queryByText(t("games.typed.submit"))).toBeNull();
  });

  it("hint sets aided", async () => {
    const { props } = setup(cafe);
    fireEvent.click(screen.getByText(t("games.hint")));
    expect(screen.getByText(/gloss-s1/)).toBeTruthy();
    fireEvent.click(screen.getByText("brave"));
    await waitFor(() => expect(props.onResult).toHaveBeenCalled());
    expect(props.onResult.mock.calls[0]?.[0]).toMatchObject({ aided: true });
  });

  it("exit works from instructions and answer", () => {
    const { props } = setup(cafe);
    fireEvent.click(screen.getByText(t("games.exit")));
    expect(props.onExit).toHaveBeenCalledTimes(1);
    cleanup();
    const onExit = vi.fn();
    render(
      <GameShell exercise={cafe} askConfidence={false} glossFor={() => ""} explanations={null}
        onResult={async () => {}} onFinish={() => {}} onExit={onExit} />,
    );
    fireEvent.click(screen.getByText(t("games.exit")));
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it("renders English text as LTR", () => {
    const { container } = setup(cafe);
    expect(container.querySelector('[lang="en"][dir="ltr"]')?.textContent).toBe("Pick brave");
  });
});

describe("GameShell shuffled options", () => {
  const four: ChoiceExercise = {
    ...cafe, id: "c4", options: ["w0", "w1", "w2", "w3"], correctIndex: 2,
  };
  const explanations = ["e0", "e1", "e2", "e3"];
  const shown = () => screen.getAllByRole("button").map((b) => b.textContent).filter((x) => /^w\d$/.test(x ?? ""));

  function findSeed(): string {
    for (let i = 0; i < 50; i++) {
      const seed = `s${i}`;
      if (shuffledOrder(4, seed).join() !== "0,1,2,3") return seed;
    }
    throw new Error("no shuffled seed");
  }

  it("reports the original index and shows the matching explanation for every option", async () => {
    const seed = findSeed();
    for (let k = 0; k < 4; k++) {
      const { props } = setup(four, { shuffleSeed: seed, explanations });
      fireEvent.click(screen.getByText(`w${k}`));
      await waitFor(() => expect(props.onResult).toHaveBeenCalled());
      const r = props.onResult.mock.calls[0]![0];
      expect(r.response).toEqual({ kind: "choice", index: k });
      expect(r.outcome).toBe(k === 2 ? "correct" : "incorrect");
      await screen.findByText(`e${k}`);
      cleanup();
    }
  });

  it("displays a permuted order, the same on remount", () => {
    const seed = findSeed();
    setup(four, { shuffleSeed: seed });
    const first = shown();
    expect(first.join()).not.toBe("w0,w1,w2,w3");
    expect([...first].sort()).toEqual(["w0", "w1", "w2", "w3"]);
    cleanup();
    setup(four, { shuffleSeed: seed });
    expect(shown()).toEqual(first);
  });

  it("keeps its mounted order when the parent rerenders with a different seed", async () => {
    const firstSeed = findSeed();
    const firstOrder = shuffledOrder(4, firstSeed);
    let nextSeed = "";
    for (let i = 50; i < 100; i++) {
      const candidate = `s${i}`;
      if (shuffledOrder(4, candidate).join() !== firstOrder.join()) {
        nextSeed = candidate;
        break;
      }
    }
    expect(nextSeed).not.toBe("");
    const { props, rerender } = setup(four, { shuffleSeed: firstSeed, explanations });
    const before = shown();
    rerender(<GameShell {...props} shuffleSeed={nextSeed} />);
    expect(shown()).toEqual(before);

    fireEvent.click(screen.getByText("w3"));
    await waitFor(() => expect(props.onResult).toHaveBeenCalledTimes(1));
    expect(props.onResult).toHaveBeenCalledWith(expect.objectContaining({
      response: { kind: "choice", index: 3 },
    }));
    await screen.findByText("e3");
  });

  it("accepts only the first of two rapid option clicks", async () => {
    const { props } = setup(four, { askConfidence: true, explanations });
    const first = screen.getByText("w1");
    const second = screen.getByText("w3");
    // Both clicks land in one batch, before React re-renders and removes the options.
    act(() => {
      fireEvent.click(first);
      fireEvent.click(second);
    });
    fireEvent.click(screen.getByText(t("games.confidence.knew")));

    await waitFor(() => expect(props.onResult).toHaveBeenCalledTimes(1));
    expect(props.onResult).toHaveBeenCalledWith(expect.objectContaining({
      response: { kind: "choice", index: 1 },
    }));
    await screen.findByText("e1");
    expect(screen.queryByText("e3")).toBeNull();
  });

  it("keeps the original order without a seed", () => {
    setup(four);
    expect(shown()).toEqual(["w0", "w1", "w2", "w3"]);
  });
});

describe("GameShell spelling note", () => {
  const recall: TypedExercise = { ...factory, acceptedAnswers: ["receive"], prompt: "Type receive" };

  async function typeAnswer(text: string) {
    fireEvent.change(await screen.findByLabelText(t("games.typed.label")), { target: { value: text } });
    fireEvent.click(screen.getByText(t("games.typed.submit")));
  }

  it("passes the diagnosis of a wrong typed recall answer and shows the note", async () => {
    const spellingNote = vi.fn(() => "NOTE-TEXT");
    setup(recall, { spellingNote });
    await typeAnswer("recieve");
    await screen.findByText("NOTE-TEXT");
    expect(spellingNote).toHaveBeenCalledWith(recall, { kind: "spelling", categories: ["ie_ei"], typo: false });
  });

  it("shows no note when the function returns null", async () => {
    setup(recall, { spellingNote: () => null });
    await typeAnswer("recieve");
    await screen.findByText(t("games.feedback.incorrect"));
    expect(screen.queryByText("NOTE-TEXT")).toBeNull();
  });

  it("does not ask for a note on a correct answer or a non-recall exercise", async () => {
    const spellingNote = vi.fn(() => "NOTE-TEXT");
    setup(recall, { spellingNote });
    await typeAnswer("receive");
    await screen.findByText(t("games.feedback.correct"));
    cleanup();
    setup({ ...recall, evidenceType: "comprehension" }, { spellingNote });
    await typeAnswer("recieve");
    await screen.findByText(t("games.feedback.incorrect"));
    expect(spellingNote).not.toHaveBeenCalled();
  });
});

describe("GameShell spelling options", () => {
  it("hides the hint button when hints are off", () => {
    setup(factory, { hints: false });
    expect(screen.queryByText(t("games.hint"))).toBeNull();
  });

  it("shows the correct spelling after a wrong answer, and a rule, when asked", async () => {
    setup(factory, { showCorrect: true, feedbackRule: "RULE-TEXT" });
    fireEvent.change(screen.getByLabelText(t("games.typed.label")), { target: { value: "kat" } });
    fireEvent.click(screen.getByText(t("games.typed.submit")));
    await screen.findByText(t("games.feedback.incorrect"));
    expect(screen.getByText("cat")).toBeTruthy();
    expect(screen.getByText("RULE-TEXT")).toBeTruthy();
  });

  it("shows no correct spelling after a right answer or by default", async () => {
    setup(factory, { showCorrect: true });
    fireEvent.change(screen.getByLabelText(t("games.typed.label")), { target: { value: "cat" } });
    fireEvent.click(screen.getByText(t("games.typed.submit")));
    await screen.findByText(t("games.feedback.correct"));
    expect(screen.queryByText(t("spelling.correct.label"), { exact: false })).toBeNull();
  });
});
