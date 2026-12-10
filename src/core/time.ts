// Pure time helpers: the study day, elapsed windows and the next local midnight.
// Nothing here reads the current time; callers pass instants in.

export const STUDY_TZ = "Asia/Jerusalem";
export const SERVICE_PERIOD_LAST_DAY = "2027-01-31";

const MS_PER_HOUR = 3_600_000;

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(tz: string): Intl.DateTimeFormat {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat("en-US", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    formatters.set(tz, f);
  }
  return f;
}

/** Calendar date (YYYY-MM-DD) of an instant in the given time zone. */
export function localDay(instant: Date, tz: string = STUDY_TZ): string {
  const parts = formatterFor(tz).formatToParts(instant);
  const get = (type: string): string => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year").padStart(4, "0")}-${get("month")}-${get("day")}`;
}

/** Real elapsed hours from `from` to `to`; negative when `to` is earlier. */
export function elapsedHours(from: Date, to: Date): number {
  return (to.getTime() - from.getTime()) / MS_PER_HOUR;
}

/** True when `later - earlier >= hours` of real elapsed time. */
export function isAtLeastHoursAfter(earlier: Date, later: Date, hours: number): boolean {
  return later.getTime() - earlier.getTime() >= hours * MS_PER_HOUR;
}

/** First instant strictly after `instant` at which the local date in `tz` changes. */
export function nextLocalMidnight(instant: Date, tz: string = STUDY_TZ): Date {
  const day = localDay(instant, tz);
  let lo = instant.getTime(); // local day === day
  // A local day is never longer than 25h; 48h is a safe bound with a different day.
  let hi = lo + 48 * MS_PER_HOUR;
  while (hi - lo > 1) {
    const mid = lo + Math.floor((hi - lo) / 2);
    if (localDay(new Date(mid), tz) === day) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return new Date(hi);
}

/** True when the local day (YYYY-MM-DD) is within the service period. */
export function isServicePeriod(day: string): boolean {
  return day <= SERVICE_PERIOD_LAST_DAY;
}
