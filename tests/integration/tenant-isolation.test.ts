import { randomUUID } from "node:crypto";

import { beforeEach, describe, expect, it } from "vitest";

import { GET as getOrganization } from "@/app/api/organizations/[organizationId]/route";
import { GET as getCurrentOrganization } from "@/app/api/organizations/current/route";
import { NotFoundError } from "@/lib/errors";
import {
  createOrganizationForOwner,
  requireOrganizationAccess,
  resolveOrganizationContext,
} from "@/modules/organizations/organization.service";

import { ORIGIN, signUpUser } from "./helpers";

type Tenant = { userId: string; cookie: string; organizationId: string };

async function createTenant(name: string): Promise<Tenant> {
  const user = await signUpUser(`Professor ${name}`);
  const { context } = await createOrganizationForOwner(user.userId, { name });
  return { userId: user.userId, cookie: user.cookie, organizationId: context.organization.id };
}

function requestOrganization(organizationId: string, cookie?: string) {
  const request = new Request(`${ORIGIN}/api/organizations/${organizationId}`, {
    headers: cookie ? { cookie } : {},
  });
  return getOrganization(request, { params: Promise.resolve({ organizationId }) });
}

describe("tenant isolation between two organizations", () => {
  let alpha: Tenant;
  let beta: Tenant;

  beforeEach(async () => {
    alpha = await createTenant("Arena Alpha");
    beta = await createTenant("Arena Beta");
  });

  describe("organization context (use case layer)", () => {
    it("resolves each user to their own organization by default", async () => {
      expect((await resolveOrganizationContext(alpha.userId))?.organization.id).toBe(
        alpha.organizationId,
      );
      expect((await resolveOrganizationContext(beta.userId))?.organization.id).toBe(
        beta.organizationId,
      );
    });

    it("ignores a client-supplied organizationId without membership", async () => {
      expect(await resolveOrganizationContext(alpha.userId, beta.organizationId)).toBeNull();
      expect(await resolveOrganizationContext(beta.userId, alpha.organizationId)).toBeNull();
      await expect(requireOrganizationAccess(alpha.userId, beta.organizationId)).rejects.toThrow(
        NotFoundError,
      );
    });

    it("rejects unknown and malformed organization ids", async () => {
      expect(await resolveOrganizationContext(alpha.userId, randomUUID())).toBeNull();
      expect(await resolveOrganizationContext(alpha.userId, "' OR 1=1 --")).toBeNull();
    });
  });

  describe("GET /api/organizations/:organizationId (HTTP adapter)", () => {
    it("returns the caller's own organization", async () => {
      const response = await requestOrganization(alpha.organizationId, alpha.cookie);
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        organization: { id: alpha.organizationId, name: "Arena Alpha" },
        membership: { role: "OWNER" },
      });
    });

    it("answers 404 when a user swaps in another organization's id", async () => {
      const response = await requestOrganization(beta.organizationId, alpha.cookie);
      expect(response.status).toBe(404);
      const body = await response.json();
      expect(JSON.stringify(body)).not.toContain("Arena Beta");
    });

    it("answers 401 without a valid session", async () => {
      expect((await requestOrganization(alpha.organizationId)).status).toBe(401);
      expect(
        (await requestOrganization(alpha.organizationId, "teachflow.session_token=forged")).status,
      ).toBe(401);
    });
  });

  describe("GET /api/organizations/current (HTTP adapter)", () => {
    function requestCurrent(cookie?: string) {
      return getCurrentOrganization(
        new Request(`${ORIGIN}/api/organizations/current`, { headers: cookie ? { cookie } : {} }),
      );
    }

    it("resolves the organization from the session only", async () => {
      const alphaResponse = await requestCurrent(alpha.cookie);
      expect(alphaResponse.status).toBe(200);
      expect(await alphaResponse.json()).toMatchObject({
        organization: { id: alpha.organizationId },
      });

      const betaResponse = await requestCurrent(beta.cookie);
      expect(await betaResponse.json()).toMatchObject({
        organization: { id: beta.organizationId },
      });
    });

    it("answers 401 without a session and 404 before onboarding", async () => {
      expect((await requestCurrent()).status).toBe(401);

      const newcomer = await signUpUser("Professor Sem Organização");
      expect((await requestCurrent(newcomer.cookie)).status).toBe(404);
    });
  });
});
