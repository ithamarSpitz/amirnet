import {
  createEmptyCard,
  fsrs,
  generatorParameters,
  Rating,
  type Card,
  type Grade,
} from "ts-fsrs";

export type AttemptOutcome =
  | "correct"
  | "incorrect"
  | "uncertain"
  | "pending"
  | "invalid_item"
  | "assisted";

export type Confidence = "knew" | "hesitated" | "guessed";

export type MemoryCard = Card;

export const DESIRED_RETENTION = 0.9;

const scheduler = fsrs(
  generatorParameters({ request_retention: DESIRED_RETENTION, enable_fuzz: false }),
);

/**
 * Maps an attempt to an FSRS rating, or null when memory must not be updated.
 *
 * - correct + knew       -> Good
 * - correct + hesitated  -> Hard
 * - correct + guessed    -> Again (a guess is not recall)
 * - correct + null       -> Good (activity without a confidence question)
 * - incorrect (any)      -> Again (never Hard for a wrong attempt)
 * - uncertain, pending, invalid_item, assisted -> null (no update)
 *
 * Easy is never produced.
 */
export function ratingFor(
  outcome: AttemptOutcome,
  confidence: Confidence | null,
): Grade | null {
  switch (outcome) {
    case "correct":
      if (confidence === "hesitated") return Rating.Hard;
      if (confidence === "guessed") return Rating.Again;
      return Rating.Good;
    case "incorrect":
      return Rating.Again;
    default:
      return null;
  }
}

export function newMemoryCard(now: Date): MemoryCard {
  return createEmptyCard(now);
}

export function applyAttempt(
  card: MemoryCard,
  outcome: AttemptOutcome,
  confidence: Confidence | null,
  now: Date,
): { card: MemoryCard; applied: boolean } {
  const rating = ratingFor(outcome, confidence);
  if (rating === null) return { card, applied: false };
  return { card: scheduler.next(card, now, rating).card, applied: true };
}
