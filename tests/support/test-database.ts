import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import { config as loadEnv } from "dotenv";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "::1"]);

/** Loads `.env.test` without touching the current process environment. */
export function loadTestEnv(): Record<string, string> {
  const parsed = loadEnv({ path: ".env.test", processEnv: {}, quiet: true }).parsed;
  if (!parsed?.DATABASE_URL) {
    throw new Error(".env.test com DATABASE_URL é obrigatório para os testes.");
  }
  return parsed;
}

/**
 * Refuses to continue unless the URL points to a local database whose name
 * ends with `_test`. Protects the development database from test cleanup.
 */
export function assertTestDatabaseUrl(databaseUrl: string | undefined) {
  if (!databaseUrl) throw new Error("DATABASE_URL não definido para os testes.");
  const url = new URL(databaseUrl);
  const name = url.pathname.replace(/^\//, "");
  if (!name.endsWith("_test") || !LOCAL_HOSTS.has(url.hostname)) {
    throw new Error(
      `Recusado: testes só podem usar um banco local terminado em "_test" (recebido "${name}" em ${url.hostname}).`,
    );
  }
}

/** Applies committed migrations to the test database (never runs `migrate reset`). */
export function migrateTestDatabase(env: Record<string, string>) {
  assertTestDatabaseUrl(env.DATABASE_URL);
  const prismaCli = fileURLToPath(
    new URL("../../node_modules/prisma/build/index.js", import.meta.url),
  );
  try {
    execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
      env: { ...process.env, ...env },
      stdio: "pipe",
    });
  } catch (error) {
    const output =
      error instanceof Error && "stdout" in error && "stderr" in error
        ? `${String(error.stdout)}${String(error.stderr)}`
        : "";
    if (output.includes("P1001")) {
      throw new Error(
        "Banco de testes inacessível na porta 5441. Rode `pnpm db:test:up` e tente de novo.",
      );
    }
    throw error;
  }
}

type RawExecutor = {
  $queryRaw<T>(query: TemplateStringsArray, ...values: unknown[]): Promise<T>;
  $executeRawUnsafe(query: string): Promise<number>;
};

/** Empties every application table in the test database. */
export async function truncateTestDatabase(db: RawExecutor) {
  assertTestDatabaseUrl(process.env.DATABASE_URL);
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'
  `;
  if (tables.length === 0) return;
  const list = tables.map(({ tablename }) => `"public"."${tablename}"`).join(", ");
  await db.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}
