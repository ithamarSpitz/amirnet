export type UnlockEntry = { countryId: string; unlockedAt: Date };

export type GateMissing = {
  unit: string;
  reason: "no_evidence" | "not_verified" | "grammar" | "skills" | "story";
  nextCheckEarliest: Date | null;
};

export type GateInput = {
  countryId: string;
  mandatorySenseIds: string[];
  senseResults: Record<string, { everVerifiedValid: boolean; nextCheckEarliest: Date | null }>;
  conditions: { grammar: boolean; skills: boolean; story: boolean };
  unlockLog: UnlockEntry[];
};

export function evaluateGate(input: GateInput): {
  alreadyUnlocked: boolean;
  eligible: boolean;
  missing: GateMissing[];
} {
  const missing: GateMissing[] = [];
  for (const id of input.mandatorySenseIds) {
    const r = Object.prototype.hasOwnProperty.call(input.senseResults, id)
      ? input.senseResults[id]
      : undefined;
    if (!r) {
      missing.push({ unit: id, reason: "no_evidence", nextCheckEarliest: null });
    } else if (!r.everVerifiedValid) {
      missing.push({ unit: id, reason: "not_verified", nextCheckEarliest: r.nextCheckEarliest });
    }
  }
  for (const name of ["grammar", "skills", "story"] as const) {
    if (!input.conditions[name]) {
      missing.push({ unit: name, reason: name, nextCheckEarliest: null });
    }
  }
  const alreadyUnlocked = input.unlockLog.some((e) => e.countryId === input.countryId);
  return { alreadyUnlocked, eligible: alreadyUnlocked || missing.length === 0, missing };
}

export function appendUnlock(log: UnlockEntry[], countryId: string, at: Date): UnlockEntry[] {
  if (log.some((e) => e.countryId === countryId)) return log;
  return [...log, { countryId, unlockedAt: at }];
}
