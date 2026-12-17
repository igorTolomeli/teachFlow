import { randomUUID } from "node:crypto";

import { describe, expect, it } from "vitest";

import { prisma } from "@/lib/database/prisma";
import { NotFoundError, ValidationError } from "@/lib/errors";
import { createOrganizationForOwner } from "@/modules/organizations/organization.service";

import { signUpUser } from "./helpers";

describe("createOrganizationForOwner (onboarding)", () => {
  it("creates the organization and an OWNER membership in one transaction", async () => {
    const { userId } = await signUpUser();

    const { context, created } = await createOrganizationForOwner(userId, {
      name: "  Arena Copacabana ",
    });

    expect(created).toBe(true);
    expect(context.role).toBe("OWNER");
    expect(context.organization).toMatchObject({
      name: "Arena Copacabana",
      timezone: "America/Sao_Paulo",
    });

    const memberships = await prisma.organizationMembership.findMany({ where: { userId } });
    expect(memberships).toEqual([
      expect.objectContaining({ organizationId: context.organization.id, role: "OWNER" }),
    ]);
  });

  it("is idempotent: a repeated submission returns the existing organization", async () => {
    const { userId } = await signUpUser();

    const first = await createOrganizationForOwner(userId, { name: "Arena 1" });
    const second = await createOrganizationForOwner(userId, { name: "Arena 2" });

    expect(second.created).toBe(false);
    expect(second.context.organization.id).toBe(first.context.organization.id);
    expect(await prisma.organization.count()).toBe(1);
  });

  it("creates a single organization under concurrent submissions", async () => {
    const { userId } = await signUpUser();

    const results = await Promise.all(
      Array.from({ length: 5 }, (_, index) =>
        createOrganizationForOwner(userId, { name: `Arena ${index}` }),
      ),
    );

    expect(results.filter((result) => result.created)).toHaveLength(1);
    expect(new Set(results.map((result) => result.context.organization.id)).size).toBe(1);
    expect(await prisma.organizationMembership.count({ where: { userId } })).toBe(1);
  });

  it("rejects invalid input on the server without writing anything", async () => {
    const { userId } = await signUpUser();

    await expect(
      createOrganizationForOwner(userId, { name: "A", timezone: "Invalid/Zone" }),
    ).rejects.toMatchObject({
      constructor: ValidationError,
      fieldErrors: { name: expect.any(Array), timezone: expect.any(Array) },
    });
    expect(await prisma.organization.count()).toBe(0);
  });

  it("fails for an unknown user", async () => {
    await expect(createOrganizationForOwner(randomUUID(), { name: "Arena" })).rejects.toThrow(
      NotFoundError,
    );
    expect(await prisma.organization.count()).toBe(0);
  });
});
