// In-memory LearningStore with the same rules as the SQL functions.
// Lets the app and tests run with no Supabase project.

import type { EvidenceEvent } from "../core/mastery";
import type { UnlockEntry } from "../core/gate";
import type { TaskKind } from "../core/planner";
import { localDay } from "../core/time";
import {
  StoreError,
  FIX_BODY_MAX,
  FIX_PREVIEW_MAX,
  fixImageExtension,
  type AttemptInput,
  type FixAuthor,
  type FixKind,
  type FixMessage,
  type FixMessageKind,
  type FixReportSummary,
  type FixStatus,
  type FixThread,
  type LearningStore,
  type LearningDaySummary,
  type OpportunityInput,
  type PlanAttempt,
  type SeenFamily,
  type SpellingErrorCount,
  type SpellingErrorRow,
  type SpellingErrors,
  type SpellingSource,
  type Settings,
  type StoredPlan,
  type StoredTask,
} from "./learningStore";

const PLAN_KINDS: readonly string[] = [
  "prior_learner_action",
  "due_review",
  "matured_assigned_check",
  "assigned_replacement",
  "unassigned_new_skill",
  "unassigned_new_sense",
  "simulation_obligation",
  "same_day_recall",
  "day_assessment",
  "spelling_practice",
  "spelling_transfer",
  "game",
  "skill_practice",
  "grammar_lesson",
  "grammar_check",
] satisfies TaskKind[];
const OUTCOMES = ["correct", "incorrect", "uncertain", "pending", "invalid_item", "assisted"];
const CONFIDENCES = ["knew", "hesitated", "guessed"];
const COUNTRIES = ["switzerland", "england", "italy", "japan"];
const MAX_INT = 2147483647;
const SPELLING_CATEGORIES: readonly string[] = [
  "double_missing",
  "double_extra",
  "ie_ei",
  "vowel",
  "silent_letter",
  "ending_suffix",
  "consonant_sound",
  "phonetic",
  "transposition",
  "keyboard_slip",
  "other",
];
const SPELLING_TTL_MS = 720 * 3600 * 1000;

type SpellingRecord = SpellingErrorRow & { createdAt: Date };
type CountKey = Omit<SpellingErrorCount, "n">;

type Opportunity = OpportunityInput & { id: string; localDay: string };
type Attempt = {
  id: string;
  opportunityId: string;
  operationId: string;
  outcome: AttemptInput["outcome"];
  confidence: AttemptInput["confidence"];
  aided: boolean;
  submittedAt: Date;
};
type PlanRecord = {
  id: string;
  seq: number;
  localDay: string;
  createdAt: Date;
  assessedAt: Date | null;
  tasks: StoredTask[];
};

function bad(message: string): StoreError {
  return new StoreError("invalid_input", message);
}

function isValidDate(day: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return d.toISOString().slice(0, 10) === day;
}

// Parses uuid text the way Postgres does (optional braces, optional hyphen
// after any group of four hex digits, any case) and returns the canonical form.
function parseUuid(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const inner = value.startsWith("{") && value.endsWith("}") ? value.slice(1, -1) : value;
  if (!/^[0-9a-f]{4}(-?[0-9a-f]{4}){7}$/i.test(inner)) return null;
  const hex = inner.replace(/-/g, "").toLowerCase();
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function isValidTime(t: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(t);
}

function copyTask(t: StoredTask): StoredTask {
  return { ...t, completedAt: t.completedAt ? new Date(t.completedAt) : null };
}

function copyPlan(p: PlanRecord): StoredPlan {
  return {
    id: p.id,
    seq: p.seq,
    localDay: p.localDay,
    assessedAt: p.assessedAt ? new Date(p.assessedAt) : null,
    tasks: p.tasks.map(copyTask),
  };
}

type TaskIn = { id: string; kind: string; minutes: number };

function validateTasks(tasks: unknown): asserts tasks is TaskIn[] {
  if (!Array.isArray(tasks)) throw new StoreError("invalid_tasks");
  const ids = new Set<string>();
  for (const t of tasks as TaskIn[]) {
    const structurallyValid =
      typeof t === "object" &&
      t !== null &&
      typeof t.id === "string" &&
      t.id.trim() !== "" &&
      typeof t.kind === "string" &&
      typeof t.minutes === "number" &&
      Number.isInteger(t.minutes) &&
      Math.abs(t.minutes) <= MAX_INT;
    if (!structurallyValid) throw new StoreError("invalid_tasks");
    if (!PLAN_KINDS.includes(t.kind) || t.minutes < 0 || ids.has(t.id)) {
      throw new StoreError("invalid_input");
    }
    ids.add(t.id);
  }
}

function copySettings(s: Settings): Settings {
  return { ...s, setupCompletedAt: new Date(s.setupCompletedAt) };
}

const FIX_STATUSES: readonly string[] = [
  "new", "explained", "proposed", "approved", "in_progress", "done",
] satisfies FixStatus[];

type FixReportRecord = {
  id: string;
  kind: FixKind;
  body: string;
  screenshotPath: string | null;
  status: FixStatus;
  createdAt: Date;
  updatedAt: Date;
  ownerSeenAt: Date | null;
  messages: FixMessage[];
};

export type MemoryStore = LearningStore & {
  purgeSpellingDetails(): Promise<number>;
  /** Test only: what the team does with the service key (S23-T3 scripts, in SQL). */
  teamPostFixMessage(m: {
    reportId: string;
    kind: Extract<FixMessageKind, "reply" | "proposal" | "status">;
    body: string;
    image?: Blob;
    newStatus?: FixStatus | null;
  }): Promise<string>;
};

export function createMemoryStore(options: { now: () => Date }): MemoryStore {
  const now = (): Date => {
    let d: Date;
    try {
      d = new Date(options.now());
    } catch {
      throw new StoreError("unknown", "clock failed");
    }
    if (Number.isNaN(d.getTime())) throw new StoreError("unknown", "clock returned an invalid date");
    return d;
  };
  let settings: Settings | null = null;
  const fixReports: FixReportRecord[] = [];
  const fixImages = new Map<string, Blob>();
  const fixUrls = new Map<string, string>();

  function fixReport(id: string): FixReportRecord {
    const r = fixReports.find((x) => x.id === parseUuid(id));
    if (!r) throw new StoreError("not_found");
    return r;
  }
  function checkFixBody(body: unknown, allowEmpty: boolean): asserts body is string {
    if (typeof body !== "string" || body.length > FIX_BODY_MAX || (!allowEmpty && body.trim() === "")) {
      throw bad("invalid text");
    }
  }
  function storeFixImage(prefix: string, image: Blob | undefined): string | null {
    if (image === undefined) return null;
    const path = `memory/${prefix}/${crypto.randomUUID()}.${fixImageExtension(image)}`;
    fixImages.set(path, image);
    return path;
  }
  function pushFixMessage(
    r: FixReportRecord,
    author: FixAuthor,
    kind: FixMessageKind,
    body: string,
    imagePath: string | null,
  ): string {
    const m: FixMessage = { id: crypto.randomUUID(), author, kind, body, imagePath, createdAt: now() };
    r.messages.push(m);
    r.updatedAt = new Date(m.createdAt);
    return m.id;
  }
  const fixUnread = (r: FixReportRecord): boolean => {
    const since = (r.ownerSeenAt ?? r.createdAt).getTime();
    return r.messages.some((m) => m.author === "team" && m.createdAt.getTime() > since);
  };
  const plans: PlanRecord[] = [];
  const attempts: Attempt[] = [];
  // Indexes of the two lists above, so a long history is not scanned once per attempt.
  const opportunityById = new Map<string, Opportunity>();
  const opportunityBySlot = new Map<string, Opportunity>();
  const attemptByOpportunity = new Map<string, Attempt>();
  const attemptByOperation = new Map<string, Attempt>();
  // Attempts by the plan id that starts their task slot (`<planId>:<task>|<item>`), in answer order.
  const attemptsByPlan = new Map<string, Attempt[]>();
  const slotKey = (day: string, slot: string, ordinal: number): string => `${day}\u0000${slot}\u0000${ordinal}`;
  const unlocks: UnlockEntry[] = [];
  const spelling: SpellingRecord[] = [];
  const folded = new Map<string, SpellingErrorCount>();

  const countKey = (k: CountKey): string =>
    [k.planId, k.source, k.aided, k.typo, k.category].join("\u0000");
  const isExpired = (r: SpellingRecord, at: Date): boolean =>
    at.getTime() >= r.createdAt.getTime() + SPELLING_TTL_MS;
  // Per-learning-day counts for rows: `all` counts rows, each category the rows holding it.
  function addCounts(
    into: Map<string, SpellingErrorCount>,
    rows: SpellingRecord[],
  ): void {
    for (const r of rows) {
      for (const category of ["all", ...r.categories]) {
        const key: CountKey = {
          planId: r.planId,
          source: r.source,
          aided: r.aided,
          typo: r.typo,
          category,
        };
        const k = countKey(key);
        const cur = into.get(k);
        if (cur) cur.n += 1;
        else into.set(k, { ...key, n: 1 });
      }
    }
  }

  const today = (): string => localDay(now());

  const latestOfDay = (day: string): PlanRecord | null =>
    plans.reduce<PlanRecord | null>(
      (best, x) => (x.localDay === day && (!best || x.seq > best.seq) ? x : best),
      null,
    );

  function createPlan(tasks: TaskIn[]): PlanRecord {
    const createdAt = now();
    const plan: PlanRecord = {
      id: crypto.randomUUID(),
      seq: plans.length + 1,
      localDay: localDay(createdAt),
      createdAt,
      assessedAt: null,
      tasks: tasks.map((t, i) => ({
        taskId: t.id,
        position: i + 1,
        kind: t.kind as StoredTask["kind"],
        minutes: t.minutes,
        status: "pending",
        completedAt: null,
      })),
    };
    plans.push(plan);
    return plan;
  }

  return {
    async teamPostFixMessage(m) {
      const r = fixReport(m.reportId);
      if (!["reply", "proposal", "status"].includes(m.kind)) throw bad("unknown kind");
      checkFixBody(m.body, true);
      if (m.newStatus != null && !FIX_STATUSES.includes(m.newStatus)) throw bad("unknown status");
      const path = storeFixImage(r.id, m.image);
      const id = pushFixMessage(r, "team", m.kind, m.body, path);
      if (m.newStatus != null) r.status = m.newStatus;
      return id;
    },

    async submitFixReport(input) {
      if (typeof input !== "object" || input === null) throw bad("report must be an object");
      if (input.kind !== "bug" && input.kind !== "suggestion") throw bad("unknown kind");
      checkFixBody(input.body, false);
      const id = crypto.randomUUID();
      const created = now();
      fixReports.push({
        id,
        kind: input.kind,
        body: input.body,
        screenshotPath: storeFixImage(id, input.screenshot),
        status: "new",
        createdAt: created,
        updatedAt: new Date(created),
        ownerSeenAt: null,
        messages: [],
      });
      return id;
    },

    async listFixReports() {
      return fixReports
        .map((r, i) => ({ r, i }))
        .sort((a, b) => b.r.createdAt.getTime() - a.r.createdAt.getTime() || b.i - a.i)
        .map(({ r }): FixReportSummary => ({
          id: r.id,
          kind: r.kind,
          status: r.status,
          preview: r.body.slice(0, FIX_PREVIEW_MAX),
          createdAt: new Date(r.createdAt),
          updatedAt: new Date(r.updatedAt),
          unread: fixUnread(r),
        }));
    },

    async getFixThread(id): Promise<FixThread> {
      const r = fixReport(id);
      return {
        report: {
          id: r.id,
          kind: r.kind,
          body: r.body,
          screenshotPath: r.screenshotPath,
          status: r.status,
          createdAt: new Date(r.createdAt),
          updatedAt: new Date(r.updatedAt),
        },
        messages: r.messages.map((m) => ({ ...m, createdAt: new Date(m.createdAt) })),
      };
    },

    async addFixComment(id, body, image) {
      const r = fixReport(id);
      checkFixBody(body, image !== undefined);
      pushFixMessage(r, "learner", "comment", body, storeFixImage(r.id, image));
    },

    async approveFixProposal(id) {
      const r = fixReport(id);
      if (r.status !== "proposed") throw new StoreError("not_proposed");
      pushFixMessage(r, "learner", "approval", "", null);
      r.status = "approved";
    },

    async markFixSeen(id) {
      fixReport(id).ownerSeenAt = now();
    },

    async fixUnreadCount() {
      return fixReports.filter(fixUnread).length;
    },

    async fixImageUrl(path) {
      const blob = fixImages.get(path);
      if (!blob) throw new StoreError("not_found");
      const cached = fixUrls.get(path);
      if (cached) return cached;
      let url: string;
      if (typeof URL.createObjectURL === "function") {
        url = URL.createObjectURL(blob);
      } else {
        const bytes = new Uint8Array(await new Response(blob).arrayBuffer());
        let bin = "";
        for (const b of bytes) bin += String.fromCharCode(b);
        url = `data:${blob.type};base64,${btoa(bin)}`;
      }
      fixUrls.set(path, url);
      return url;
    },

    async serverNow() {
      return now();
    },

    async getSettings() {
      return settings ? copySettings(settings) : null;
    },

    async saveSettings(s) {
      const weekday = s?.simulationWeekday as unknown;
      const reminder = s?.reminderTime as unknown;
      if (weekday === null || weekday === undefined || reminder === null || reminder === undefined) {
        throw new StoreError("missing_setting");
      }
      if (typeof weekday !== "number" || !Number.isInteger(weekday) || weekday < 0 || weekday > 6) {
        throw bad("simulationWeekday must be an integer 0..6");
      }
      if (typeof reminder !== "string" || !isValidTime(reminder)) {
        throw bad("reminderTime must be HH:MM or HH:MM:SS");
      }
      if (s.examDate !== null && s.examDate !== undefined) {
        if (typeof s.examDate !== "string" || !isValidDate(s.examDate)) {
          throw bad("examDate must be YYYY-MM-DD");
        }
      }
      settings = {
        examDate: s.examDate ?? null,
        simulationWeekday: weekday,
        reminderTime: reminder,
        setupCompletedAt: settings ? settings.setupCompletedAt : now(),
      };
      return copySettings(settings);
    },

    async getPlan(day) {
      const p = latestOfDay(day);
      return p ? copyPlan(p) : null;
    },

    async savePlan(tasks) {
      validateTasks(tasks);
      const day = today();
      const existing = latestOfDay(day);
      if (existing) return existing.id;
      return createPlan(tasks).id;
    },

    async getCurrentPlan() {
      const p = plans.reduce<PlanRecord | null>((best, x) => (!best || x.seq > best.seq ? x : best), null);
      return p ? copyPlan(p) : null;
    },

    async startLearningDay(afterSeq, tasks) {
      validateTasks(tasks);
      if (!Number.isInteger(afterSeq) || afterSeq < 0) throw bad("afterSeq must be an integer >= 0");
      const next = plans.find((p) => p.seq === afterSeq + 1);
      if (next) return next.id;
      if (plans.length !== afterSeq) throw new StoreError("out_of_order");
      return createPlan(tasks).id;
    },

    async getPlanBySeq(seq) {
      const p = plans.find((x) => x.seq === seq);
      return p ? copyPlan(p) : null;
    },

    async listLearningDays(): Promise<LearningDaySummary[]> {
      return [...plans]
        .sort((x, y) => x.seq - y.seq)
        .map((p) => ({
          seq: p.seq,
          id: p.id,
          localDay: p.localDay,
          createdAt: new Date(p.createdAt),
          assessedAt: p.assessedAt ? new Date(p.assessedAt) : null,
          pending: p.tasks.filter((t) => t.status === "pending").length,
          done: p.tasks.filter((t) => t.status === "done").length,
        }));
    },

    async markDayAssessed(planId) {
      const id = parseUuid(planId);
      if (id === null) throw bad("planId must be a uuid");
      const plan = plans.find((p) => p.id === id);
      if (!plan) throw new StoreError("not_found");
      if (plan.assessedAt === null) plan.assessedAt = now();
    },

    async listPlanAttempts(planId): Promise<PlanAttempt[]> {
      const id = parseUuid(planId);
      if (id === null) throw bad("planId must be a uuid");
      if (!plans.some((p) => p.id === id)) throw new StoreError("not_found");
      const out: PlanAttempt[] = [];
      for (const a of attemptsByPlan.get(id) ?? []) {
        const o = opportunityById.get(a.opportunityId);
        if (!o) continue;
        out.push({
          opportunityId: o.id,
          taskSlotId: o.taskSlotId,
          itemId: o.itemId,
          familyId: o.familyId,
          senseIds: [...o.senseIds],
          evidenceType: o.evidenceType,
          phase: o.phase,
          outcome: a.outcome,
          confidence: a.confidence,
          aided: a.aided,
          submittedAt: new Date(a.submittedAt),
        });
      }
      return out;
    },

    async recordSpellingError(e) {
      if (typeof e !== "object" || e === null)
        throw bad("input must be an object");
      const opportunityId = parseUuid(e.opportunityId);
      if (opportunityId === null) throw bad("opportunityId must be a uuid");
      if (
        !Array.isArray(e.categories) ||
        e.categories.length === 0 ||
        e.categories.some(
          (c) => typeof c !== "string" || !SPELLING_CATEGORIES.includes(c),
        ) ||
        typeof e.typo !== "boolean"
      ) {
        throw bad(
          "categories must be a non-empty list of known ids and typo a boolean",
        );
      }
      const o = opportunityById.get(opportunityId);
      if (!o) throw new StoreError("not_found");
      const a = attemptByOpportunity.get(o.id);
      if (!a) throw new StoreError("not_found");
      if (a.outcome !== "incorrect" || o.evidenceType !== "recall") {
        throw bad("only a wrong recall answer has spelling errors");
      }
      const colon = o.taskSlotId.indexOf(":");
      const head = colon < 0 ? null : parseUuid(o.taskSlotId.slice(0, colon));
      const plan = head === null ? undefined : plans.find((p) => p.id === head);
      if (!plan) throw new StoreError("not_found");
      if (now().getTime() >= a.submittedAt.getTime() + SPELLING_TTL_MS) {
        throw new StoreError("expired");
      }
      if (spelling.some((r) => r.opportunityId === o.id)) return;
      const source: SpellingSource = o.itemId.startsWith("gen:spell-practice:")
        ? "spell_practice"
        : o.itemId.startsWith("gen:spell-transfer:")
          ? "spell_transfer"
          : "study";
      spelling.push({
        opportunityId: o.id,
        senseId: o.senseIds[0]!,
        planId: plan.id,
        localDay: plan.localDay,
        source,
        aided: a.aided,
        categories: [...new Set(e.categories)].sort(),
        typo: e.typo,
        createdAt: new Date(a.submittedAt),
      });
    },

    async listSpellingErrors(): Promise<SpellingErrors> {
      const at = now();
      const seqOf = (planId: string): number =>
        plans.find((p) => p.id === planId)?.seq ?? 0;
      const recent = spelling
        .filter((r) => !isExpired(r, at))
        .sort((x, y) => seqOf(x.planId) - seqOf(y.planId))
        .map((r) => ({
          opportunityId: r.opportunityId,
          senseId: r.senseId,
          planId: r.planId,
          localDay: r.localDay,
          source: r.source,
          aided: r.aided,
          categories: [...r.categories],
          typo: r.typo,
        }));
      const merged = new Map<string, SpellingErrorCount>();
      for (const [k, c] of folded) merged.set(k, { ...c });
      addCounts(
        merged,
        spelling.filter((r) => isExpired(r, at)),
      );
      const counts = [...merged.values()].sort(
        (x, y) =>
          seqOf(x.planId) - seqOf(y.planId) ||
          x.source.localeCompare(y.source) ||
          Number(x.aided) - Number(y.aided) ||
          Number(x.typo) - Number(y.typo) ||
          x.category.localeCompare(y.category),
      );
      return { recent, counts };
    },

    /** Test hook: fold every expired row into the counts and delete it; returns the number. */
    async purgeSpellingDetails() {
      const at = now();
      const gone = spelling.filter((r) => isExpired(r, at));
      addCounts(folded, gone);
      for (const r of gone) spelling.splice(spelling.indexOf(r), 1);
      return gone.length;
    },

    async listSeenFamilies(): Promise<SeenFamily[]> {
      const seen = new Map<string, SeenFamily>();
      for (const a of attempts) {
        const o = opportunityById.get(a.opportunityId);
        if (!o) continue;
        for (const senseId of o.senseIds) {
          seen.set(`${senseId}\u0000${o.familyId}`, { senseId, familyId: o.familyId });
        }
      }
      return [...seen.values()];
    },

    async completeTask(planId, taskId) {
      const id = parseUuid(planId);
      if (id === null) throw bad("planId must be a uuid");
      if (typeof taskId !== "string") throw bad("taskId must be a string");
      const task = plans.find((p) => p.id === id)?.tasks.find((t) => t.taskId === taskId);
      if (!task) throw new StoreError("not_found");
      if (task.status === "pending") {
        const completedAt = now();
        task.status = "done";
        task.completedAt = completedAt;
      }
    },

    async allocateOpportunity(o) {
      if (typeof o !== "object" || o === null) {
        throw bad("opportunity must be an object");
      }
      if (!Number.isInteger(o.attemptOrdinal) || o.attemptOrdinal < 1 || o.attemptOrdinal > MAX_INT) {
        throw bad("attemptOrdinal must be an integer >= 1");
      }
      if (!Number.isInteger(o.itemVersion) || o.itemVersion < 1 || o.itemVersion > MAX_INT) {
        throw bad("itemVersion must be an integer >= 1");
      }
      if (o.evidenceType !== "recall" && o.evidenceType !== "comprehension") {
        throw bad("unknown evidenceType");
      }
      if (o.phase !== "initial" && o.phase !== "delayed" && o.phase !== "practice") {
        throw bad("unknown phase");
      }
      if (
        typeof o.taskSlotId !== "string" ||
        typeof o.itemId !== "string" ||
        typeof o.familyId !== "string"
      ) {
        throw bad("taskSlotId, itemId and familyId must be strings");
      }
      if (
        !Array.isArray(o.senseIds) ||
        o.senseIds.length === 0 ||
        o.senseIds.some((s) => typeof s !== "string")
      ) {
        throw bad("senseIds must be a non-empty array of strings");
      }
      const day = today();
      const existing = opportunityBySlot.get(slotKey(day, o.taskSlotId, o.attemptOrdinal));
      if (existing) return existing.id;
      const created: Opportunity = {
        ...o,
        senseIds: [...o.senseIds],
        id: crypto.randomUUID(),
        localDay: day,
      };
      opportunityById.set(created.id, created);
      opportunityBySlot.set(slotKey(day, o.taskSlotId, o.attemptOrdinal), created);
      return created.id;
    },

    async submitAttempt(a) {
      if (typeof a !== "object" || a === null) {
        throw bad("attempt must be an object");
      }
      const opportunityId = parseUuid(a.opportunityId);
      const operationId = parseUuid(a.operationId);
      if (opportunityId === null || operationId === null) {
        throw bad("opportunityId and operationId must be uuids");
      }
      if (!opportunityById.has(opportunityId)) {
        throw new StoreError("not_found");
      }
      const sameOp = attemptByOperation.get(operationId);
      if (sameOp) {
        if (sameOp.opportunityId === opportunityId) {
          return { id: sameOp.id, submittedAt: new Date(sameOp.submittedAt) };
        }
        throw new StoreError("operation_conflict");
      }
      if (attemptByOpportunity.has(opportunityId)) {
        throw new StoreError("already_answered");
      }
      if (!OUTCOMES.includes(a.outcome)) throw bad("unknown outcome");
      if (a.confidence !== null && !CONFIDENCES.includes(a.confidence as string)) {
        throw bad("unknown confidence");
      }
      if (typeof a.aided !== "boolean") throw bad("aided must be boolean");
      const attempt: Attempt = {
        id: crypto.randomUUID(),
        opportunityId,
        operationId,
        outcome: a.outcome,
        confidence: a.confidence,
        aided: a.aided,
        submittedAt: now(),
      };
      attempts.push(attempt);
      attemptByOpportunity.set(opportunityId, attempt);
      attemptByOperation.set(operationId, attempt);
      const slot = opportunityById.get(opportunityId)?.taskSlotId ?? "";
      const planKey = slot.slice(0, Math.max(0, slot.indexOf(":")));
      if (planKey !== "") (attemptsByPlan.get(planKey) ?? attemptsByPlan.set(planKey, []).get(planKey)!).push(attempt);
      return { id: attempt.id, submittedAt: new Date(attempt.submittedAt) };
    },

    async listEvidenceEvents() {
      const events: EvidenceEvent[] = [];
      for (const a of attempts) {
        const o = opportunityById.get(a.opportunityId);
        if (!o || (o.phase !== "initial" && o.phase !== "delayed")) continue;
        for (const senseId of o.senseIds) {
          events.push({
            id: a.id,
            senseId,
            phase: o.phase,
            evidenceType: o.evidenceType,
            outcome: a.outcome,
            confidence: a.confidence,
            aided: a.aided,
            itemFamilyId: o.familyId,
            itemValid: true,
            submittedAt: new Date(a.submittedAt),
          });
        }
      }
      return events;
    },

    async listUnlocks() {
      return unlocks.map((u) => ({ ...u, unlockedAt: new Date(u.unlockedAt) }));
    },

    async recordUnlock(countryId) {
      if (!COUNTRIES.includes(countryId)) throw new StoreError("not_found");
      let entry = unlocks.find((u) => u.countryId === countryId);
      if (!entry) {
        entry = { countryId, unlockedAt: now() };
        unlocks.push(entry);
      }
      return { ...entry, unlockedAt: new Date(entry.unlockedAt) };
    },
  };
}
