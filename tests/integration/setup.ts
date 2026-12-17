import { afterAll, beforeEach } from "vitest";

import { prisma } from "@/lib/database/prisma";

import { assertTestDatabaseUrl, truncateTestDatabase } from "../support/test-database";

assertTestDatabaseUrl(process.env.DATABASE_URL);

beforeEach(async () => {
  await truncateTestDatabase(prisma);
});

afterAll(async () => {
  await prisma.$disconnect();
});
