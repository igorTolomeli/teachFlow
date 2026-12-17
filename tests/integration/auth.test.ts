import { describe, expect, it } from "vitest";

import { auth } from "@/lib/auth/auth";
import { prisma } from "@/lib/database/prisma";

import { authRequest, cookieHeaderFrom, signUpUser, TEST_PASSWORD } from "./helpers";

describe("authentication (Better Auth + PostgreSQL)", () => {
  it("signs up with a hashed password, a persisted session and a secure cookie", async () => {
    const response = await authRequest("/sign-up/email", {
      name: "  Ana Souza ",
      email: " Ana.Souza@Example.com ",
      password: TEST_PASSWORD,
    });
    expect(response.status).toBe(200);

    const user = await prisma.user.findUniqueOrThrow({
      where: { email: "ana.souza@example.com" },
      include: { accounts: true, sessions: true },
    });
    expect(user.name).toBe("Ana Souza");
    expect(user.accounts[0]?.password).toBeTruthy();
    expect(user.accounts[0]?.password).not.toContain(TEST_PASSWORD);
    expect(user.sessions).toHaveLength(1);

    const sessionCookie = response.headers
      .getSetCookie()
      .find((cookie) => cookie.startsWith("teachflow.session_token="));
    expect(sessionCookie).toMatch(/HttpOnly/i);
    expect(sessionCookie).toMatch(/SameSite=Lax/i);
  });

  it("validates sign-up input on the server even when the client is bypassed", async () => {
    const response = await authRequest("/sign-up/email", {
      name: "A",
      email: "short-name@example.com",
      password: TEST_PASSWORD,
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toMatchObject({ code: "INVALID_SIGN_UP_INPUT" });
    expect(await prisma.user.count()).toBe(0);
  });

  it("rejects duplicate e-mails", async () => {
    const { email } = await signUpUser();
    const response = await authRequest("/sign-up/email", {
      name: "Outra Pessoa",
      email,
      password: TEST_PASSWORD,
    });
    expect(response.status).toBe(422);
    expect(await prisma.user.count()).toBe(1);
  });

  it("signs in, resolves the session from the database and signs out", async () => {
    const { email, userId } = await signUpUser();

    const wrong = await authRequest("/sign-in/email", { email, password: "senha-errada-1" });
    expect(wrong.status).toBe(401);

    const signIn = await authRequest("/sign-in/email", { email, password: TEST_PASSWORD });
    expect(signIn.status).toBe(200);
    const cookie = cookieHeaderFrom(signIn);

    const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
    expect(session?.user.id).toBe(userId);

    const signOut = await authRequest("/sign-out", {}, { cookie });
    expect(signOut.status).toBe(200);

    expect(await auth.api.getSession({ headers: new Headers({ cookie }) })).toBeNull();
  });

  it("trusts only BETTER_AUTH_URL and the configured development tunnel (HTTPS)", async () => {
    const context = await auth.$context;
    expect(context.isTrustedOrigin("http://localhost:3201")).toBe(true);
    expect(context.isTrustedOrigin("https://teste-local.trycloudflare.com")).toBe(true);
    expect(context.isTrustedOrigin("http://teste-local.trycloudflare.com")).toBe(false);
    expect(context.isTrustedOrigin("https://evil.example")).toBe(false);
    expect(context.isTrustedOrigin("https://trycloudflare.com.evil.example")).toBe(false);
  });

  it("rate limits repeated sign-in attempts (persisted in PostgreSQL)", async () => {
    const { email } = await signUpUser();

    const statuses: number[] = [];
    for (let attempt = 0; attempt < 6; attempt++) {
      const response = await authRequest("/sign-in/email", { email, password: "senha-errada-1" });
      statuses.push(response.status);
    }

    expect(statuses.slice(0, 5).every((status) => status === 401)).toBe(true);
    expect(statuses[5]).toBe(429);
    expect(await prisma.rateLimit.count()).toBeGreaterThan(0);
  });
});
