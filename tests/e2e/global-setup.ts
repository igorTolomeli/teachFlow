import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "../../src/generated/prisma/client";
import {
  assertTestDatabaseUrl,
  loadTestEnv,
  migrateTestDatabase,
  truncateTestDatabase,
} from "../support/test-database";

export default async function globalSetup() {
  const env = loadTestEnv();
  assertTestDatabaseUrl(env.DATABASE_URL);
  process.env.DATABASE_URL = env.DATABASE_URL;

  migrateTestDatabase(env);

  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });
  try {
    await truncateTestDatabase(db);
  } finally {
    await db.$disconnect();
  }
}
