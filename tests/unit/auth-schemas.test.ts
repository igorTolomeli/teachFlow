import { describe, expect, it } from "vitest";

import { getAuthErrorMessage } from "@/lib/auth/auth-errors";
import { signInSchema, signUpSchema } from "@/lib/auth/auth.schemas";

describe("signUpSchema", () => {
  it("normalizes name and email", () => {
    const result = signUpSchema.parse({
      name: "  Ana Souza ",
      email: " Ana@Example.COM ",
      password: "senha-forte-123",
    });
    expect(result).toEqual({
      name: "Ana Souza",
      email: "ana@example.com",
      password: "senha-forte-123",
    });
  });

  it.each([
    [{ name: "A", email: "ana@example.com", password: "senha-forte" }, "name"],
    [{ name: "Ana", email: "not-an-email", password: "senha-forte" }, "email"],
    [{ name: "Ana", email: "ana@example.com", password: "curta" }, "password"],
    [{ name: "Ana", email: "ana@example.com", password: "x".repeat(129) }, "password"],
  ])("rejects %j", (input, field) => {
    const result = signUpSchema.safeParse(input);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path[0]).toBe(field);
  });
});

describe("signInSchema", () => {
  it("requires email and password", () => {
    expect(signInSchema.safeParse({ email: "", password: "" }).success).toBe(false);
    expect(signInSchema.safeParse({ email: "a@b.co", password: "x" }).success).toBe(true);
  });
});

describe("getAuthErrorMessage", () => {
  it("maps known Better Auth codes and rate limiting", () => {
    expect(getAuthErrorMessage({ code: "INVALID_EMAIL_OR_PASSWORD" })).toBe(
      "E-mail ou senha incorretos.",
    );
    expect(getAuthErrorMessage({ status: 429 })).toMatch(/Muitas tentativas/);
  });

  it("falls back to a generic message without leaking details", () => {
    expect(getAuthErrorMessage({ code: "SOMETHING_INTERNAL", message: "stack" })).toBe(
      "Não foi possível concluir a operação. Tente novamente.",
    );
  });
});
