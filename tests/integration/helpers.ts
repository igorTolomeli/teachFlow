import { randomUUID } from "node:crypto";

import { auth } from "@/lib/auth/auth";

export const ORIGIN = process.env.BETTER_AUTH_URL ?? "http://localhost:3201";
export const TEST_PASSWORD = "senha-segura-123";

/** Sends a real HTTP request through the Better Auth handler (rate limit and origin checks apply). */
export function authRequest(
  path: string,
  body?: Record<string, unknown>,
  options: { cookie?: string } = {},
) {
  return auth.handler(
    new Request(`${ORIGIN}/api/auth${path}`, {
      method: body ? "POST" : "GET",
      headers: {
        origin: ORIGIN,
        ...(body ? { "content-type": "application/json" } : {}),
        ...(options.cookie ? { cookie: options.cookie } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    }),
  );
}

/** Converts Set-Cookie response headers into a Cookie request header. */
export function cookieHeaderFrom(response: Response) {
  return response.headers
    .getSetCookie()
    .map((cookie) => cookie.split(";")[0])
    .join("; ");
}

export async function signUpUser(name = "Professor Teste") {
  const email = `prof-${randomUUID()}@example.com`;
  const response = await authRequest("/sign-up/email", { name, email, password: TEST_PASSWORD });
  if (response.status !== 200) {
    throw new Error(`Sign-up falhou (${response.status}): ${await response.text()}`);
  }
  const body = (await response.json()) as { user: { id: string } };
  return { userId: body.user.id, email, cookie: cookieHeaderFrom(response) };
}
