/**
 * Calendar arithmetic in an IANA time zone without external libraries.
 *
 * A "local date" is a `YYYY-MM-DD` string in the organization's time zone and
 * a "minute of day" is the number of minutes after local midnight. Instants
 * are always `Date` objects (UTC). Conversions use the zone's real offset at
 * each instant, so daylight-saving transitions are handled.
 */

export type LocalDate = string;

const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;
const DAY_MS = 86_400_000;

export const WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const;

export function isLocalDate(value: string): boolean {
  const match = LOCAL_DATE.exec(value);
  if (!match) return false;
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  return date.toISOString().slice(0, 10) === value;
}

function utcMidnight(date: LocalDate): number {
  const match = LOCAL_DATE.exec(date);
  if (!match || !isLocalDate(date)) throw new RangeError(`Data inválida: ${date}`);
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

export function addDays(date: LocalDate, days: number): LocalDate {
  return new Date(utcMidnight(date) + days * DAY_MS).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekdayOf(date: LocalDate): number {
  return new Date(utcMidnight(date)).getUTCDay();
}

export function daysBetween(from: LocalDate, to: LocalDate): number {
  return Math.round((utcMidnight(to) - utcMidnight(from)) / DAY_MS);
}

/** Monday of the week containing `date`. */
export function startOfWeek(date: LocalDate): LocalDate {
  return addDays(date, -((weekdayOf(date) + 6) % 7));
}

export function startOfMonth(date: LocalDate): LocalDate {
  return `${date.slice(0, 7)}-01`;
}

export function addMonths(date: LocalDate, months: number): LocalDate {
  const midnight = new Date(utcMidnight(startOfMonth(date)));
  midnight.setUTCMonth(midnight.getUTCMonth() + months);
  return midnight.toISOString().slice(0, 10);
}

/** Values of `@db.Date` columns arrive as UTC midnight. */
export function fromDateOnly(value: Date): LocalDate {
  return value.toISOString().slice(0, 10);
}

export function toDateOnly(date: LocalDate): Date {
  return new Date(utcMidnight(date));
}

export function parseTime(value: string): number | null {
  const match = TIME.exec(value);
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function formatMinuteOfDay(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  return `${String(hours).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

const partsFormatters = new Map<string, Intl.DateTimeFormat>();

function zonedParts(instant: Date, timeZone: string) {
  let formatter = partsFormatters.get(timeZone);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });
    partsFormatters.set(timeZone, formatter);
  }
  const parts = Object.fromEntries(
    formatter.formatToParts(instant).map((part) => [part.type, part.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
    seconds: Number(parts.second),
  };
}

/** Offset of the zone at `instant`, in milliseconds (local − UTC). */
function offsetAt(instant: Date, timeZone: string): number {
  const local = zonedParts(instant, timeZone);
  const asUtc = utcMidnight(local.date) + local.minutes * 60_000 + local.seconds * 1000;
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000;
}

/**
 * UTC instant of a local wall-clock time. A repeated time (DST fall-back)
 * resolves to its first occurrence; a time skipped by a DST jump is shifted
 * forward by the gap (02:30 → 03:30), like Temporal's "compatible" mode.
 */
export function zonedTimeToUtc(date: LocalDate, minuteOfDay: number, timeZone: string): Date {
  const wallClock = utcMidnight(date) + minuteOfDay * 60_000;
  const offsetBefore = offsetAt(new Date(wallClock - DAY_MS), timeZone);
  const offsetAfter = offsetAt(new Date(wallClock + DAY_MS), timeZone);
  const matching = [wallClock - offsetBefore, wallClock - offsetAfter]
    .sort((a, b) => a - b)
    .find((candidate) => {
      const local = zonedParts(new Date(candidate), timeZone);
      return utcMidnight(local.date) + local.minutes * 60_000 === wallClock;
    });
  return new Date(matching ?? wallClock - offsetBefore);
}

export function toLocalDate(instant: Date, timeZone: string): LocalDate {
  return zonedParts(instant, timeZone).date;
}

export function toMinuteOfDay(instant: Date, timeZone: string): number {
  return zonedParts(instant, timeZone).minutes;
}

/** UTC bounds [start, end) of the local days from `from` to `to` (inclusive). */
export function localDaysRange(from: LocalDate, to: LocalDate, timeZone: string) {
  return {
    start: zonedTimeToUtc(from, 0, timeZone),
    end: zonedTimeToUtc(addDays(to, 1), 0, timeZone),
  };
}
