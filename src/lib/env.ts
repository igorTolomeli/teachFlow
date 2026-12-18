import "server-only";

import { z } from "zod";

import { splitTunnelHosts, TUNNEL_HOST_PATTERN } from "./dev-tunnel";

const booleanFlag = z
  .enum(["true", "false"])
  .default("true")
  .transform((value) => value === "true");

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET deve ter pelo menos 32 caracteres"),
  BETTER_AUTH_URL: z.url({ protocol: /^https?$/ }),
  AUTH_RATE_LIMIT_ENABLED: booleanFlag,
  AUTH_CLIENT_IP_HEADER: z
    .string()
    .trim()
    .toLowerCase()
    .optional()
    .transform((value) => (value ? value : undefined)),
  LESSON_GENERATION_HORIZON_DAYS: z.coerce
    .number()
    .int()
    .min(7, "LESSON_GENERATION_HORIZON_DAYS deve ser de 7 a 366 dias")
    .max(366, "LESSON_GENERATION_HORIZON_DAYS deve ser de 7 a 366 dias")
    .default(60),
  DEV_TUNNEL_HOSTS: z
    .string()
    .optional()
    .transform(splitTunnelHosts)
    .pipe(
      z.array(
        z
          .string()
          .regex(TUNNEL_HOST_PATTERN, "DEV_TUNNEL_HOSTS aceita hostnames como *.trycloudflare.com"),
      ),
    ),
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

export function parseServerEnv(source: Record<string, string | undefined>): ServerEnv {
  const result = serverEnvSchema.safeParse(source);
  if (!result.success) {
    const issues = result.error.issues
      .map((issue) => `- ${issue.path.join(".")}: ${issue.message}`)
      .join("\n");
    throw new Error(`Variáveis de ambiente inválidas:\n${issues}`);
  }
  return result.data;
}

let cached: ServerEnv | undefined;

/** Validated server environment. Parsed lazily so builds don't require secrets. */
export function getServerEnv(): ServerEnv {
  cached ??= parseServerEnv(process.env);
  return cached;
}
