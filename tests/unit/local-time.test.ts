import { describe, expect, it } from "vitest";

import {
  addDays,
  addMonths,
  daysBetween,
  formatMinuteOfDay,
  fromDateOnly,
  isLocalDate,
  localDaysRange,
  parseTime,
  startOfMonth,
  startOfWeek,
  toDateOnly,
  toLocalDate,
  toMinuteOfDay,
  weekdayOf,
  zonedTimeToUtc,
} from "@/lib/local-time";

describe("local dates", () => {
  it("validates real calendar dates only", () => {
    expect(isLocalDate("2026-02-28")).toBe(true);
    expect(isLocalDate("2028-02-29")).toBe(true);
    expect(isLocalDate("2026-02-29")).toBe(false);
    expect(isLocalDate("2026-13-01")).toBe(false);
    expect(isLocalDate("26-01-01")).toBe(false);
  });

  it("does calendar arithmetic across months and years", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(daysBetween("2026-12-17", "2027-01-16")).toBe(30);
    expect(addMonths("2026-12-17", 1)).toBe("2027-01-01");
    expect(addMonths("2026-01-31", -1)).toBe("2025-12-01");
    expect(startOfMonth("2026-12-17")).toBe("2026-12-01");
  });

  it("uses Sunday = 0 and weeks starting on Monday", () => {
    expect(weekdayOf("2026-12-17")).toBe(4);
    expect(weekdayOf("2026-12-20")).toBe(0);
    expect(startOfWeek("2026-12-17")).toBe("2026-12-14");
    expect(startOfWeek("2026-12-20")).toBe("2026-12-14");
    expect(startOfWeek("2026-12-14")).toBe("2026-12-14");
  });

  it("round-trips @db.Date values", () => {
    expect(fromDateOnly(toDateOnly("2026-12-17"))).toBe("2026-12-17");
  });

  it("parses and formats times of day", () => {
    expect(parseTime("07:05")).toBe(425);
    expect(parseTime("23:59")).toBe(1439);
    expect(parseTime("24:00")).toBeNull();
    expect(parseTime("7:05")).toBeNull();
    expect(formatMinuteOfDay(425)).toBe("07:05");
  });
});

describe("time zones", () => {
  it("converts São Paulo wall-clock time to UTC (UTC−3, no DST)", () => {
    const instant = zonedTimeToUtc("2026-12-17", 18 * 60, "America/Sao_Paulo");
    expect(instant.toISOString()).toBe("2026-12-17T21:00:00.000Z");
    expect(toLocalDate(instant, "America/Sao_Paulo")).toBe("2026-12-17");
    expect(toMinuteOfDay(instant, "America/Sao_Paulo")).toBe(18 * 60);
  });

  it("keeps late-evening lessons on the local day", () => {
    const instant = zonedTimeToUtc("2026-12-17", 22 * 60, "America/Sao_Paulo");
    expect(instant.toISOString()).toBe("2026-12-18T01:00:00.000Z");
    expect(toLocalDate(instant, "America/Sao_Paulo")).toBe("2026-12-17");
  });

  it("handles other Brazilian offsets", () => {
    expect(zonedTimeToUtc("2026-12-17", 8 * 60, "America/Manaus").toISOString()).toBe(
      "2026-12-17T12:00:00.000Z",
    );
    expect(zonedTimeToUtc("2026-12-17", 8 * 60, "America/Noronha").toISOString()).toBe(
      "2026-12-17T10:00:00.000Z",
    );
  });

  it("follows daylight saving changes", () => {
    expect(zonedTimeToUtc("2026-07-01", 9 * 60, "America/New_York").toISOString()).toBe(
      "2026-07-01T13:00:00.000Z",
    );
    expect(zonedTimeToUtc("2026-12-01", 9 * 60, "America/New_York").toISOString()).toBe(
      "2026-12-01T14:00:00.000Z",
    );
  });

  it("shifts a time skipped by DST forward and picks the first of a repeated time", () => {
    // 2026-03-08 02:30 does not exist in New York (clocks jump 02:00 → 03:00).
    const skipped = zonedTimeToUtc("2026-03-08", 2 * 60 + 30, "America/New_York");
    expect(skipped.toISOString()).toBe("2026-03-08T07:30:00.000Z");
    // 2026-10-25 02:30 happens twice in Berlin; the first one is CEST (UTC+2).
    const repeated = zonedTimeToUtc("2026-10-25", 2 * 60 + 30, "Europe/Berlin");
    expect(repeated.toISOString()).toBe("2026-10-25T00:30:00.000Z");
  });

  it("builds [start, end) bounds of local days", () => {
    const range = localDaysRange("2026-12-14", "2026-12-20", "America/Sao_Paulo");
    expect(range.start.toISOString()).toBe("2026-12-14T03:00:00.000Z");
    expect(range.end.toISOString()).toBe("2026-12-21T03:00:00.000Z");
  });
});
