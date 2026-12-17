import { describe, expect, it } from "vitest";

import { parseServerEnv } from "@/lib/env";
import { redact } from "@/lib/logger";
import { routes, safeRedirectPath } from "@/lib/routes";

import { assertTestDatabaseUrl } from "../support/test-database";

const validEnv = {
  DATABASE_URL: "postgresql://u:p@localhost:5440/teachflow_dev",
  BETTER_AUTH_SECRET: "x".repeat(32),
  BETTER_AUTH_URL: "http://localhost:3100",
};

describe("parseServerEnv", () => {
  it("applies defaults", () => {
    const env = parseServerEnv(validEnv);
    expect(env.AUTH_RATE_LIMIT_ENABLED).toBe(true);
    expect(env.AUTH_CLIENT_IP_HEADER).toBeUndefined();
    expect(env.NODE_ENV).toBe("development");
  });

  it("rejects short secrets and non-postgres URLs", () => {
    expect(() => parseServerEnv({ ...validEnv, BETTER_AUTH_SECRET: "short" })).toThrow(
      /BETTER_AUTH_SECRET/,
    );
    expect(() => parseServerEnv({ ...validEnv, DATABASE_URL: "mysql://localhost/db" })).toThrow(
      /DATABASE_URL/,
    );
  });

  it("does not echo secret values in error messages", () => {
    const secret = "short-secret-value";
    expect(() => parseServerEnv({ ...validEnv, BETTER_AUTH_SECRET: secret })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining(secret) }),
    );
  });
});

describe("redact", () => {
  it("removes sensitive keys at any depth", () => {
    expect(
      redact({
        userId: "u1",
        password: "123",
        nested: { sessionToken: "abc", email: "a@b.co", ok: true },
        list: [{ authorization: "Bearer x" }],
      }),
    ).toEqual({
      userId: "u1",
      password: "[redacted]",
      nested: { sessionToken: "[redacted]", email: "[redacted]", ok: true },
      list: [{ authorization: "[redacted]" }],
    });
  });

  it("serializes errors without stack traces", () => {
    expect(redact(new Error("boom"))).toEqual({ name: "Error", message: "boom" });
  });
});

describe("safeRedirectPath", () => {
  it.each([
    ["/painel", "/painel"],
    ["/conta?tab=1", "/conta?tab=1"],
    ["//evil.com", routes.dashboard],
    ["https://evil.com", routes.dashboard],
    ["/\\evil.com", routes.dashboard],
    [null, routes.dashboard],
  ])("%s → %s", (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });
});

describe("assertTestDatabaseUrl", () => {
  it("accepts only local databases ending in _test", () => {
    expect(() =>
      assertTestDatabaseUrl("postgresql://u:p@localhost:5441/teachflow_test"),
    ).not.toThrow();
    expect(() => assertTestDatabaseUrl("postgresql://u:p@localhost:5440/teachflow_dev")).toThrow();
    expect(() => assertTestDatabaseUrl("postgresql://u:p@db.prod.com:5432/app_test")).toThrow();
    expect(() => assertTestDatabaseUrl(undefined)).toThrow();
  });
});
