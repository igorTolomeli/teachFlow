import { expect, test, type Page } from "@playwright/test";

import { completeOnboarding, newTeacher, signUp } from "./helpers";

async function currentOrganizationId(page: Page): Promise<string> {
  const response = await page.request.get("/api/organizations/current");
  expect(response.status()).toBe(200);
  const body = (await response.json()) as { organization: { id: string } };
  return body.organization.id;
}

test("a teacher cannot read another organization by changing the id", async ({ browser }) => {
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();

  try {
    const teacherA = newTeacher("Caio");
    const teacherB = newTeacher("Duda");
    await signUp(pageA, teacherA);
    await completeOnboarding(pageA, teacherA);
    await signUp(pageB, teacherB);
    await completeOnboarding(pageB, teacherB);

    const organizationA = await currentOrganizationId(pageA);
    const organizationB = await currentOrganizationId(pageB);
    expect(organizationA).not.toBe(organizationB);

    const own = await pageA.request.get(`/api/organizations/${organizationA}`);
    expect(own.status()).toBe(200);

    const foreign = await pageA.request.get(`/api/organizations/${organizationB}`);
    expect(foreign.status()).toBe(404);
    expect(await foreign.text()).not.toContain(teacherB.organizationName);

    const anonymous = await contextA.request.fetch(`/api/organizations/${organizationA}`, {
      headers: { cookie: "" },
    });
    expect(anonymous.status()).toBe(401);
  } finally {
    await contextA.close();
    await contextB.close();
  }
});
