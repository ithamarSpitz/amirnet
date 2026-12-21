import { describe, expect, it } from "vitest";
import type { Exercise, TypedExercise } from "../content/exercise";
import type { GenSense } from "./generatedItems";
import {
  buildPracticeSet,
  type PlannedPracticeQuestion,
  type PracticeAnswer,
  type PracticeSource,
} from "./practiceSet";

const licence = { source: "test", licence: "test", attribution: "test" };
const senses: GenSense[] = ["a", "b", "c", "d", "e"].map((id) => ({
  id,
  lemma: `word-${id}`,
  pos: "noun",
  gloss: `gloss-${id}`,
}));

function typed(id: string): TypedExercise {
  return {
    id: `item-${id}`,
    version: 1,
    familyId: `family-${id}`,
    senseIds: [id],
    evidenceType: "recall",
    skill: "vocabulary",
    template: "word_factory",
    licence,
    kind: "typed",
    prompt: "type",
    acceptedAnswers: [`word-${id}`],
  };
}

function choice(id: string): Exercise {
  return {
    id: `meaning-${id}`,
    version: 1,
    familyId: `meaning-family-${id}`,
    senseIds: [id],
    evidenceType: "comprehension",
    skill: "vocabulary",
    template: "cafe",
    licence,
    kind: "choice",
    passage: null,
    prompt: "choose",
    options: [id],
    correctIndex: 0,
    evidence: null,
  };
}

function multiTyped(id: string, senseIds: string[]): TypedExercise {
  return {
    ...typed(id),
    id: `item-${id}`,
    familyId: `family-${id}`,
    senseIds,
  };
}

function planned(exercise: Exercise, taskId: string, phase: PlannedPracticeQuestion["phase"] = "practice"):
  PlannedPracticeQuestion {
  return { taskId, exercise, phase };
}

function questions(ids: string[], delayed = new Set<number>()): PlannedPracticeQuestion[] {
  return ids.map((id, index) => ({
    taskId: delayed.has(index) ? `check:${id}` : `recall:${id}:${index}`,
    exercise: typed(id),
    phase: delayed.has(index) ? "delayed" : "practice",
  }));
}

function answer(
  question: PlannedPracticeQuestion | Exercise,
  outcome: "correct" | "incorrect" = "correct",
  source: PracticeSource = "planned",
  over: Partial<PracticeAnswer> = {},
): PracticeAnswer {
  const exercise = "exercise" in question ? question.exercise : question;
  const taskId = "exercise" in question ? question.taskId : `${source}:${exercise.senseIds[0]}`;
  return {
    taskId,
    itemId: exercise.id,
    senseIds: exercise.senseIds,
    exerciseKind: exercise.kind,
    evidenceType: exercise.evidenceType,
    phase: "practice",
    outcome,
    confidence: null,
    aided: source === "helper",
    source,
    ...over,
  };
}

describe("practice sets", () => {
  it("rebuilds position and stops exactly after question ten", () => {
    const planned = questions(["a", "b", "c", "d", "e", "a", "b", "c", "d", "e", "a"]);
    const four = planned.slice(0, 4).map((q) => answer(q));
    expect(buildPracticeSet({ questions: planned, currentHistory: four, meaningCandidates: senses }).position).toBe("5 of 10");

    const ten = planned.slice(0, 10).map((q) => answer(q));
    const end = buildPracticeSet({ questions: planned, currentHistory: ten, meaningCandidates: senses });
    expect(end.status).toBe("set_end");
    expect(end.setNumber).toBe(1);
    expect(end.position).toBe("10 of 10");
    expect(end.nextQuestion).toBeNull();
    const continued = buildPracticeSet({ questions: planned, currentHistory: ten, meaningCandidates: senses, continueAfterSetEnd: true });
    expect([continued.setNumber, continued.position]).toEqual([2, "1 of 10"]);
  });

  it("does not start a filler-only set after a full plan", () => {
    const planned = questions(["a", "b", "c", "d", "e", "a", "b", "c", "d", "e"]);
    const history = planned.map((question) => answer(question));
    const result = buildPracticeSet({
      questions: planned,
      currentHistory: history,
      meaningCandidates: senses,
      continueAfterSetEnd: true,
    });
    expect(result.status).toBe("plan_end");
    expect(result.nextQuestion).toBeNull();
  });

  it("inserts a helper, three other words and then an unaided rewrite", () => {
    const planned = questions(["b", "a", "c", "a", "d", "e", "b", "c", "d", "e"]);
    const history = planned.slice(0, 4).map((q, i) => answer(q, i === 1 || i === 3 ? "incorrect" : "correct"));
    let result = buildPracticeSet({ questions: planned, currentHistory: history, meaningCandidates: senses });
    expect(result.nextQuestion?.exercise.id).toBe("gen:helper:a");
    expect(result.nextQuestion?.exercise.kind).toBe("choice");
    expect(result.nextQuestion?.aided).toBe(true);
    history.push(answer(result.nextQuestion!.exercise, "correct", "helper"));

    for (const expected of ["d", "e", "b"]) {
      result = buildPracticeSet({ questions: planned, currentHistory: history, meaningCandidates: senses });
      expect(result.nextQuestion?.exercise.senseIds).toEqual([expected]);
      history.push(answer(result.nextQuestion!, "correct", result.nextQuestion!.source));
    }
    result = buildPracticeSet({ questions: planned, currentHistory: history, meaningCandidates: senses });
    expect(result.nextQuestion?.exercise.id).toBe("gen:rewrite:a");
    expect(result.nextQuestion?.exercise.kind).toBe("typed");
  });

  it("carries an unfinished helper gap into the next learning day", () => {
    const priorQuestions = questions(["b", "c", "d", "e", "b", "c", "a", "a"]);
    const previous = priorQuestions.map((q, i) => answer(q, i >= 6 ? "incorrect" : "correct"));
    const helper = buildPracticeSet({ questions: priorQuestions, currentHistory: previous, meaningCandidates: senses }).nextQuestion!;
    previous.push(answer(helper, "correct", "helper"));
    previous.push(answer(choice("b"), "correct", "filler"));
    expect(previous).toHaveLength(10);

    const currentQuestions = questions(["c", "d", "a"]);
    const first = buildPracticeSet({ questions: currentQuestions, currentHistory: [], previousHistory: previous, meaningCandidates: senses });
    expect(first.nextQuestion?.exercise.senseIds).toEqual(["c"]);
    const current = [answer(first.nextQuestion!, "correct", first.nextQuestion!.source)];
    const second = buildPracticeSet({ questions: currentQuestions, currentHistory: current, previousHistory: previous, meaningCandidates: senses });
    expect(second.nextQuestion?.exercise.senseIds).toEqual(["d"]);
    current.push(answer(second.nextQuestion!, "correct", second.nextQuestion!.source));
    const third = buildPracticeSet({ questions: currentQuestions, currentHistory: current, previousHistory: previous, meaningCandidates: senses });
    expect(third.position).toBe("3 of 10");
    expect(third.nextQuestion?.exercise.id).toBe("gen:rewrite:a");
  });

  it("carries an unfinished helper gap across sets in the same plan", () => {
    const plannedQuestions = questions(["b", "c", "d", "e", "b", "c", "a", "a", "b", "c", "d"]);
    const history = plannedQuestions.slice(0, 8).map((q, index) =>
      answer(q, index >= 6 ? "incorrect" : "correct", "planned", { aided: index < 6 }),
    );

    let result = buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: senses });
    expect(result.nextQuestion?.exercise.id).toBe("gen:helper:a");
    history.push(answer(result.nextQuestion!, "correct", "helper"));

    result = buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: senses });
    expect(result.position).toBe("10 of 10");
    expect(result.nextQuestion?.exercise.senseIds).toEqual(["b"]);
    history.push(answer(result.nextQuestion!, "correct", result.nextQuestion!.source));
    expect(buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: senses }).status)
      .toBe("set_end");

    for (const expected of ["c", "d"]) {
      result = buildPracticeSet({
        questions: plannedQuestions,
        currentHistory: history,
        meaningCandidates: senses,
        continueAfterSetEnd: true,
      });
      expect(result.nextQuestion?.exercise.senseIds).toEqual([expected]);
      history.push(answer(result.nextQuestion!, "correct", result.nextQuestion!.source));
    }
    result = buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: senses });
    expect(result.position).toBe("3 of 10");
    expect(result.nextQuestion?.exercise.id).toBe("gen:rewrite:a");
  });

  it("drops and replaces writing after a streak spanning two sets, but keeps a delayed check", () => {
    const plannedQuestions = [
      ...["b", "c", "d", "e", "b", "c", "d", "e", "b"].map((id, index) =>
        planned(choice(id), `recall:${id}:meaning:${index}`),
      ),
      planned(typed("a"), "recall:a:first"),
      planned(typed("a"), "recall:a:second"),
      planned(typed("a"), "recall:a:drop"),
      planned(typed("b"), "recall:b:replacement"),
      planned(typed("a"), "check:a", "delayed"),
    ];
    const history = plannedQuestions.slice(0, 10).map((question) => answer(question));
    expect(buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: senses }).status)
      .toBe("set_end");

    let rebuilt = buildPracticeSet({
      questions: plannedQuestions,
      currentHistory: history,
      meaningCandidates: senses,
      continueAfterSetEnd: true,
    });
    expect(rebuilt.nextQuestion?.taskId).toBe("recall:a:second");
    history.push(answer(rebuilt.nextQuestion!, "correct", rebuilt.nextQuestion!.source));

    rebuilt = buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: senses });
    expect(rebuilt.writingState.a?.writingComplete).toBe(true);
    expect(rebuilt.dropped.map((question) => question.taskId)).toEqual(["recall:a:drop"]);
    expect(rebuilt.dropped.some((question) => question.taskId === "check:a")).toBe(false);
    expect(rebuilt.nextQuestion?.taskId).toBe("recall:b:replacement");
    expect(rebuilt.nextQuestion?.source).toBe("replacement");

    const reloaded = buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: senses });
    expect(reloaded.writingState.a?.writingComplete).toBe(true);
    expect(reloaded.nextQuestion?.taskId).toBe("recall:b:replacement");
    history.push(answer(reloaded.nextQuestion!, "correct", reloaded.nextQuestion!.source));
    expect(buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: senses })
      .nextQuestion?.taskId).toBe("check:a");
  });

  it("does not count learn practice or aided answers toward the streak", () => {
    const planned = questions(["a", "a", "a", "a"]);
    const history = [
      answer(planned[0]!, "correct", "planned", { taskId: "learn:a", phase: "practice" }),
      answer(planned[1]!, "correct", "planned", { aided: true }),
      answer(planned[2]!, "correct"),
    ];
    const result = buildPracticeSet({ questions: planned, currentHistory: history, meaningCandidates: senses });
    expect(result.writingState.a?.correctInRow).toBe(1);
    expect(result.writingState.a?.writingComplete).toBe(false);
  });

  it("counts a wrong learn-task practice item toward the helper trigger", () => {
    const plannedQuestions = questions(["a", "a"]);
    const history = [
      answer(plannedQuestions[0]!, "incorrect", "planned", { taskId: "learn:a", phase: "practice" }),
      answer(plannedQuestions[1]!, "incorrect"),
    ];
    const result = buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: senses });
    expect(result.writingState.a?.correctInRow).toBe(0);
    expect(result.nextQuestion?.exercise.id).toBe("gen:helper:a");
  });

  it("resets correct streak on a wrong answer", () => {
    const plannedQuestions = questions(["a", "a", "a", "a", "a"]);
    const history = [
      answer(plannedQuestions[0]!),
      answer(plannedQuestions[1]!, "incorrect"),
      answer(plannedQuestions[2]!),
    ];
    let result = buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: senses });
    expect(result.writingState.a?.correctInRow).toBe(1);
    expect(result.writingState.a?.writingComplete).toBe(false);
    history.push(answer(plannedQuestions[3]!));
    result = buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: senses });
    expect(result.writingState.a?.writingComplete).toBe(true);
    expect(result.dropped.map((question) => question.taskId)).toEqual([plannedQuestions[4]!.taskId]);
  });

  it("starts another helper cycle after two new wrong writings", () => {
    const planned = questions(["a", "a", "b", "c", "d", "a"]);
    const history = [answer(planned[0]!, "incorrect"), answer(planned[1]!, "incorrect")];
    const helper = buildPracticeSet({ questions: planned, currentHistory: history, meaningCandidates: senses }).nextQuestion!;
    history.push(answer(helper, "correct", "helper"));
    for (const question of planned.slice(2, 5)) history.push(answer(question));
    const rewrite = buildPracticeSet({ questions: planned, currentHistory: history, meaningCandidates: senses }).nextQuestion!;
    history.push(answer(rewrite, "incorrect", "rewrite"));
    history.push(answer(planned[5]!, "incorrect"));
    const again = buildPracticeSet({ questions: planned, currentHistory: history, meaningCandidates: senses });
    expect(again.nextQuestion?.exercise.id).toBe("gen:helper:a");
  });

  it("serves waiting words oldest first without shortening either three-question gap", () => {
    const bothFirst = planned(multiTyped("both-first", ["a", "b"]), "recall:both:first");
    const bothSecond = planned(multiTyped("both-second", ["a", "b"]), "recall:both:second");
    const plannedQuestions = [bothFirst, bothSecond, ...questions(["c", "d"])];
    const history = [answer(bothFirst, "incorrect"), answer(bothSecond, "incorrect")];

    let result = buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: senses });
    expect(result.nextQuestion?.exercise.id).toBe("gen:helper:a");
    history.push(answer(result.nextQuestion!, "correct", "helper"));

    result = buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: senses });
    expect(result.nextQuestion?.exercise.id).toBe("gen:helper:b");
    history.push(answer(result.nextQuestion!, "correct", "helper"));

    for (const expected of ["c", "d"]) {
      result = buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: senses });
      expect(result.nextQuestion?.exercise.senseIds).toEqual([expected]);
      history.push(answer(result.nextQuestion!, "correct", result.nextQuestion!.source));
    }
    result = buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: senses });
    expect(result.nextQuestion?.exercise.id).toBe("gen:rewrite:a");
    history.push(answer(result.nextQuestion!, "correct", "rewrite"));
    result = buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: senses });
    expect(result.nextQuestion?.exercise.id).toBe("gen:rewrite:b");
  });

  it("uses a carried rewrite before the next planned replacement", () => {
    const previousHistory = [
      answer(typed("b"), "incorrect"),
      answer(typed("b"), "incorrect"),
      answer(choice("b"), "correct", "helper"),
      answer(choice("c"), "correct", "filler"),
      answer(choice("d"), "correct", "filler"),
      answer(choice("e"), "correct", "filler"),
    ];
    const currentHistory = [
      answer(typed("a"), "correct", "rewrite"),
      answer(typed("a"), "correct", "rewrite"),
    ];
    const plannedQuestions = questions(["a", "c"]);
    const result = buildPracticeSet({
      questions: plannedQuestions,
      currentHistory,
      previousHistory,
      meaningCandidates: senses,
    });
    expect(result.dropped.map((question) => question.taskId)).toEqual([plannedQuestions[0]!.taskId]);
    expect(result.nextQuestion?.exercise.id).toBe("gen:rewrite:b");
  });

  it("uses a meaning filler when a drop has no rewrite or planned replacement", () => {
    const currentHistory = [
      answer(typed("a"), "correct", "rewrite"),
      answer(typed("a"), "correct", "rewrite"),
    ];
    const plannedQuestions = questions(["a"]);
    const result = buildPracticeSet({ questions: plannedQuestions, currentHistory, meaningCandidates: senses });
    expect(result.dropped.map((question) => question.taskId)).toEqual([plannedQuestions[0]!.taskId]);
    expect(result.nextQuestion?.source).toBe("filler");
    expect(result.nextQuestion?.exercise.senseIds).toEqual(["b"]);
  });

  it("does not label a planned question as a replacement for a later drop", () => {
    const plannedQuestions = questions(["b", "a"]);
    const currentHistory = [
      answer(typed("a"), "correct", "rewrite"),
      answer(typed("a"), "correct", "rewrite"),
    ];
    const result = buildPracticeSet({ questions: plannedQuestions, currentHistory, meaningCandidates: senses });
    expect(result.dropped.map((question) => question.taskId)).toEqual([plannedQuestions[1]!.taskId]);
    expect(result.nextQuestion?.taskId).toBe(plannedQuestions[0]!.taskId);
    expect(result.nextQuestion?.source).toBe("planned");
  });

  it("fills a started set from today's meanings, then eligible studied meanings", () => {
    const plannedQuestions = [planned(choice("a"), "recall:a:meaning")];
    const history = [answer(plannedQuestions[0]!)];
    let result = buildPracticeSet({
      questions: plannedQuestions,
      currentHistory: history,
      meaningCandidates: { today: [senses[1]!], studied: [senses[2]!] },
    });
    expect(result.nextQuestion?.source).toBe("filler");
    expect(result.nextQuestion?.exercise.senseIds).toEqual(["b"]);

    const completedTodayHistory = [
      ...history,
      answer(typed("b"), "correct", "rewrite"),
      answer(typed("b"), "correct", "rewrite"),
    ];
    result = buildPracticeSet({
      questions: plannedQuestions,
      currentHistory: completedTodayHistory,
      meaningCandidates: { today: [senses[1]!], studied: [senses[2]!] },
    });
    expect(result.nextQuestion?.source).toBe("filler");
    expect(result.nextQuestion?.exercise.senseIds).toEqual(["c"]);

    const short = buildPracticeSet({
      questions: plannedQuestions,
      currentHistory: history,
      meaningCandidates: [],
    });
    expect(short.status).toBe("plan_end");
    expect(short.nextQuestion).toBeNull();
  });

  it("holds a short set when a helper gap has no valid other-word question", () => {
    const plannedQuestions = questions(["a", "a", "a"]);
    const history = [
      answer(plannedQuestions[0]!, "incorrect"),
      answer(plannedQuestions[1]!, "incorrect"),
    ];
    const helper = buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: senses })
      .nextQuestion!;
    history.push(answer(helper, "correct", "helper"));

    const held = buildPracticeSet({ questions: plannedQuestions, currentHistory: history, meaningCandidates: [senses[0]!] });
    expect(held.status).toBe("set_end");
    expect(held.nextQuestion).toBeNull();
    expect(held.done).toHaveLength(2);
    expect(held.dropped).toEqual([]);
    expect(held.writingState.a?.remainingGap).toBe(3);

    const resumed = buildPracticeSet({
      questions: plannedQuestions,
      currentHistory: history,
      meaningCandidates: senses,
      continueAfterSetEnd: true,
    });
    expect(resumed.nextQuestion?.source).toBe("filler");
    expect(resumed.nextQuestion?.exercise.senseIds).toEqual(["b"]);
  });
});

describe("skill practice writing", () => {
  it("drops a focus writing item of a word whose streak reached 2 today, but keeps its meaning item", () => {
    const first = planned(typed("a"), "recall:a:first");
    const second = planned(typed("a"), "recall:a:second");
    const focusWriting = planned(typed("a"), "focus:a+b+c");
    const focusMeaning = planned(choice("a"), "focus:a+b+c");
    const all = [first, second, focusWriting, focusMeaning];
    const history = [answer(first), answer(second)];
    const result = buildPracticeSet({ questions: all, currentHistory: history, meaningCandidates: senses });
    expect(result.writingState.a?.writingComplete).toBe(true);
    expect(result.dropped.map((q) => q.exercise.id)).toEqual([focusWriting.exercise.id]);
    expect(result.nextQuestion?.exercise.id).toBe(focusMeaning.exercise.id);
  });

  it("keeps the focus writing item while the streak is below 2", () => {
    const first = planned(typed("a"), "recall:a:first");
    const focusWriting = planned(typed("a"), "focus:a+b+c");
    const result = buildPracticeSet({
      questions: [first, focusWriting],
      currentHistory: [answer(first)],
      meaningCandidates: senses,
    });
    expect(result.dropped).toEqual([]);
    expect(result.nextQuestion?.taskId).toBe("focus:a+b+c");
  });
});
