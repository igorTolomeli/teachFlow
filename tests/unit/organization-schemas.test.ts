import { describe, expect, it } from "vitest";

import {
  createOrganizationSchema,
  DEFAULT_TIMEZONE,
  normalizeTimeZone,
} from "@/modules/organizations/organization.schemas";
import { BRAZIL_TIME_ZONES } from "@/modules/organizations/timezones";

describe("createOrganizationSchema", () => {
  it("trims the name and defaults the timezone to America/Sao_Paulo", () => {
    const result = createOrganizationSchema.parse({ name: "  Arena Futevôlei  " });
    expect(result).toEqual({ name: "Arena Futevôlei", timezone: DEFAULT_TIMEZONE });
  });

  it("canonicalizes IANA timezone names", () => {
    const result = createOrganizationSchema.parse({ name: "Arena", timezone: "america/manaus" });
    expect(result.timezone).toBe("America/Manaus");
  });

  it.each([
    [{ name: "A" }, "name"],
    [{ name: "x".repeat(121) }, "name"],
    [{ name: "Arena", timezone: "Mars/Olympus" }, "timezone"],
    [{}, "name"],
  ])("rejects invalid input %j", (input, field) => {
    const result = createOrganizationSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((issue) => issue.path[0])).toContain(field);
  });
});

describe("BRAZIL_TIME_ZONES", () => {
  it("contains only valid, canonical IANA names", () => {
    for (const { value } of BRAZIL_TIME_ZONES) {
      expect(normalizeTimeZone(value)).toBe(value);
    }
  });
});
