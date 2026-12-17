import "server-only";

import { prismaAdapter } from "@better-auth/prisma-adapter";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";
import { z } from "zod";

import { prisma } from "@/lib/database/prisma";
import { getServerEnv } from "@/lib/env";
import { logger } from "@/lib/logger";

import { PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, signUpSchema } from "./auth.schemas";

export const AUTH_COOKIE_PREFIX = "teachflow";

const env = getServerEnv();

if (
  env.NODE_ENV === "production" &&
  process.env.NEXT_PHASE !== "phase-production-build" &&
  env.AUTH_RATE_LIMIT_ENABLED &&
  !env.AUTH_CLIENT_IP_HEADER
) {
  logger.warn("AUTH_CLIENT_IP_HEADER is not set: all clients share one auth rate limit counter.");
}

// Development tunnels only: production must expose a single public origin (BETTER_AUTH_URL).
const tunnelOrigins =
  env.NODE_ENV === "production" ? [] : env.DEV_TUNNEL_HOSTS.map((host) => `https://${host}`);

export const auth = betterAuth({
  appName: "TeachFlow",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.BETTER_AUTH_URL, ...tunnelOrigins],
  database: prismaAdapter(prisma, { provider: "postgresql", transaction: true }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: PASSWORD_MIN_LENGTH,
    maxPasswordLength: PASSWORD_MAX_LENGTH,
    autoSignIn: true,
    requireEmailVerification: false,
  },
  session: {
    expiresIn: 60 * 60 * 24 * 30,
    updateAge: 60 * 60 * 24,
  },
  rateLimit: {
    enabled: env.AUTH_RATE_LIMIT_ENABLED,
    storage: "database",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 600, max: 5 },
    },
  },
  advanced: {
    cookiePrefix: AUTH_COOKIE_PREFIX,
    defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
    database: { generateId: "uuid" },
    ipAddress: {
      ipAddressHeaders: env.AUTH_CLIENT_IP_HEADER ? [env.AUTH_CLIENT_IP_HEADER] : [],
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path !== "/sign-up/email") return;

      const result = signUpSchema.safeParse(ctx.body);
      if (!result.success) {
        throw new APIError("BAD_REQUEST", {
          code: "INVALID_SIGN_UP_INPUT",
          message: z.prettifyError(result.error),
        });
      }

      return {
        context: { ...ctx, body: { ...ctx.body, ...result.data } },
      };
    }),
  },
  plugins: [nextCookies()],
});

export type AuthSession = typeof auth.$Infer.Session;
