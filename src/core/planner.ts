import { isServicePeriod } from "./time";

export type TaskKind =
  | "prior_learner_action"
  | "due_review"
  | "matured_assigned_check"
  | "assigned_replacement"
  | "unassigned_new_skill"
  | "unassigned_new_sense"
  | "server_only_pending"
  | "simulation_obligation"
  | "optional_existing_practice"
  | "same_day_recall"
  | "day_assessment";

export type PlanTask = {
  id: string;
  kind: TaskKind;
  minutes: number;
  dueAt: Date | null;
  order: number;
};

export type DeferralReason = "prior_work_first" | "not_simulation_day" | "backlog" | "over_budget";

export type DailyPlanInput = {
  localDay: string;
  isSimulationDay: boolean;
  requestedMinutes: number;
  tasks: PlanTask[];
};

export type DailyPlan = {
  tasks: PlanTask[];
  deferred: { id: string; reason: DeferralReason }[];
  waiting: PlanTask[];
  budgetMinutes: number;
  remainingMinutes: number;
  reason: "prior_work" | "obligations" | "new_material" | "empty";
};

const SERVICE_CAP_MINUTES = 60;
const POST_SERVICE_CAP_MINUTES = 360;

function byOrderThenId(a: PlanTask, b: PlanTask): number {
  if (a.order !== b.order) return a.order - b.order;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

function byDueThenId(a: PlanTask, b: PlanTask): number {
  if (a.dueAt === null && b.dueAt !== null) return 1;
  if (a.dueAt !== null && b.dueAt === null) return -1;
  if (a.dueAt !== null && b.dueAt !== null) {
    const diff = a.dueAt.getTime() - b.dueAt.getTime();
    if (diff !== 0) return diff;
  }
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

export function buildDailyPlan(input: DailyPlanInput): DailyPlan {
  const service = isServicePeriod(input.localDay);
  const cap = service ? SERVICE_CAP_MINUTES : POST_SERVICE_CAP_MINUTES;
  const budgetMinutes = Math.min(input.requestedMinutes, cap);
  const ofKind = (...kinds: TaskKind[]): PlanTask[] =>
    input.tasks.filter((t) => kinds.includes(t.kind));

  const planned: PlanTask[] = [];
  const deferred: DailyPlan["deferred"] = [];
  let used = 0;

  // (a) prior learner work, always kept.
  const prior = ofKind("prior_learner_action").sort(byOrderThenId);
  for (const t of prior) {
    planned.push(t);
    used += t.minutes;
  }

  const fits = (t: PlanTask): boolean => used + t.minutes <= budgetMinutes;
  const sims = ofKind("simulation_obligation").sort(byOrderThenId);
  let simPlanned = false;

  // (b) simulations during the service period: outside the cap.
  if (service) {
    for (const t of sims) {
      if (prior.length > 0) deferred.push({ id: t.id, reason: "prior_work_first" });
      else if (!input.isSimulationDay) deferred.push({ id: t.id, reason: "not_simulation_day" });
      else {
        planned.push(t);
        simPlanned = true;
      }
    }
  }

  // (c) obligations; after the service period simulations come first and count.
  const obligations = ofKind("due_review", "matured_assigned_check", "assigned_replacement").sort(
    byDueThenId,
  );
  const candidates: PlanTask[] = [];
  if (!service) {
    for (const t of sims) {
      if (prior.length > 0) deferred.push({ id: t.id, reason: "prior_work_first" });
      else if (!input.isSimulationDay) deferred.push({ id: t.id, reason: "not_simulation_day" });
      else candidates.push(t);
    }
  }
  candidates.push(...obligations);
  let allFitted = true;
  for (const t of candidates) {
    if (fits(t)) {
      planned.push(t);
      used += t.minutes;
      if (t.kind === "simulation_obligation") simPlanned = true;
    } else {
      deferred.push({ id: t.id, reason: "over_budget" });
      allFitted = false;
    }
  }
  // Step (c) is non-empty when it holds any obligation, even if none fitted.
  const stepCNonEmpty = candidates.length > 0 || simPlanned;

  // (d) new material only with no backlog.
  const units = [
    ...ofKind("unassigned_new_skill").sort(byOrderThenId),
    ...ofKind("unassigned_new_sense").sort(byOrderThenId),
  ];
  let newAdded = 0;
  if (prior.length > 0 || !allFitted) {
    for (const t of units) deferred.push({ id: t.id, reason: "backlog" });
  } else {
    for (const t of units) {
      if (fits(t)) {
        planned.push(t);
        used += t.minutes;
        newAdded++;
      } else deferred.push({ id: t.id, reason: "over_budget" });
    }
  }

  // (e) server-only work waits; (f) optional practice is never planned.
  const waiting = ofKind("server_only_pending").sort(byOrderThenId);

  let counted = 0;
  for (const t of planned) {
    if (service && t.kind === "simulation_obligation") continue;
    counted += t.minutes;
  }

  const reason: DailyPlan["reason"] =
    prior.length > 0
      ? "prior_work"
      : stepCNonEmpty
        ? "obligations"
        : newAdded > 0
          ? "new_material"
          : "empty";

  return {
    tasks: planned,
    deferred,
    waiting,
    budgetMinutes,
    remainingMinutes: Math.max(0, budgetMinutes - counted),
    reason,
  };
}
