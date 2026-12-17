import { describe, expect, it } from "vitest";

import { formatLongDate, greetingFor, hourInTimeZone } from "@/lib/dates";

describe("date helpers respect the organization time zone", () => {
  const instant = new Date("2026-12-17T14:30:00Z");

  it("computes the local hour", () => {
    expect(hourInTimeZone(instant, "America/Sao_Paulo")).toBe(11);
    expect(hourInTimeZone(instant, "America/Manaus")).toBe(10);
    expect(hourInTimeZone(new Date("2026-12-17T03:00:00Z"), "America/Sao_Paulo")).toBe(0);
  });

  it.each([
    ["2026-12-17T11:00:00Z", "Bom dia"],
    ["2026-12-17T17:00:00Z", "Boa tarde"],
    ["2026-12-17T23:30:00Z", "Boa noite"],
    ["2026-12-17T06:00:00Z", "Boa noite"],
  ])("%s in São Paulo → %s", (iso, expected) => {
    expect(greetingFor(new Date(iso), "America/Sao_Paulo")).toBe(expected);
  });

  it("formats the date in Portuguese for the local day", () => {
    expect(formatLongDate(new Date("2026-12-18T01:00:00Z"), "America/Sao_Paulo")).toBe(
      "quinta-feira, 17 de dezembro",
    );
  });
});
