/**
 * Explicit, idempotent demo data for local development: `pnpm db:seed`.
 * Never deletes or overwrites anything — existing records are reused as-is.
 */
import "dotenv/config";

import { z } from "zod";

const seedEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  SEED_DEMO_EMAIL: z.email("SEED_DEMO_EMAIL deve ser um e-mail válido."),
  SEED_DEMO_PASSWORD: z.string().min(8, "Defina SEED_DEMO_PASSWORD (mínimo de 8 caracteres)."),
});

const DEMO_NAME = "Professor Demo";
const DEMO_ORGANIZATION = { name: "Futevôlei Demo", timezone: "America/Sao_Paulo" };

async function main() {
  const parsed = seedEnvSchema.safeParse(process.env);
  if (!parsed.success) {
    throw new Error(parsed.error.issues.map((issue) => issue.message).join("\n"));
  }
  const env = parsed.data;
  if (env.NODE_ENV === "production") {
    throw new Error("Recusado: o seed de demonstração não roda em produção.");
  }

  const { auth } = await import("@/lib/auth/auth");
  const { prisma } = await import("@/lib/database/prisma");
  const { createOrganizationForOwner } =
    await import("@/modules/organizations/organization.service");

  try {
    const email = env.SEED_DEMO_EMAIL.toLowerCase();
    let user = await prisma.user.findUnique({ where: { email }, select: { id: true } });

    if (user) {
      console.info("Conta de demonstração já existe; senha e dados mantidos.");
    } else {
      const result = await auth.api.signUpEmail({
        body: { name: DEMO_NAME, email, password: env.SEED_DEMO_PASSWORD },
      });
      user = { id: result.user.id };
      console.info("Conta de demonstração criada.");
    }

    const { context, created } = await createOrganizationForOwner(user.id, DEMO_ORGANIZATION);
    console.info(
      created
        ? `Organização "${context.organization.name}" criada.`
        : `Usuário já participa de "${context.organization.name}"; nada a criar.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Falha ao executar o seed.");
  process.exitCode = 1;
});
