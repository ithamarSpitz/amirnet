export type Skill =
  | "vocabulary"
  | "grammar"
  | "sentence_completion"
  | "reading"
  | "restatement";

export type Template = "suitcase" | "cafe" | "archive" | "word_factory";

type ExerciseBase = {
  id: string;
  version: number;
  familyId: string;
  senseIds: string[];
  evidenceType: "recall" | "comprehension";
  skill: Skill;
  template: Template;
  licence: { source: string; licence: string; attribution: string };
};

export type ChoiceExercise = ExerciseBase & {
  kind: "choice";
  passage: string | null;
  prompt: string;
  options: string[];
  correctIndex: number;
  evidence: { start: number; end: number } | null;
};

export type MatchExercise = ExerciseBase & {
  kind: "match";
  pairs: { english: string; senseId: string }[];
};

export type TypedExercise = ExerciseBase & {
  kind: "typed";
  prompt: string;
  acceptedAnswers: string[];
};

export type Exercise = ChoiceExercise | MatchExercise | TypedExercise;

export type Response =
  | { kind: "choice"; index: number }
  | { kind: "match"; pairs: Record<string, string> }
  | { kind: "typed"; text: string };
