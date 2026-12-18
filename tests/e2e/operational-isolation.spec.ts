import { randomUUID } from "node:crypto";

import { expect, test, type Page } from "@playwright/test";

import { completeOnboarding, newTeacher, signUp } from "./helpers";

/**
 * Pages under the dashboard `loading.tsx` stream, so `notFound()` keeps the
 * HTTP 200 and Next.js marks the document `noindex` (soft 404).
 */
async function expectNotFoundPage(page: Page, path: string) {
  const response = await page.goto(path);
  expect([200, 404], path).toContain(response?.status());
  await expect(page.getByRole("heading", { name: "Página não encontrada" }), path).toBeVisible();
  await expect(
    page.locator('meta[name="robots"][content*="noindex"]').first(),
    path,
  ).toBeAttached();
}

test("dados operacionais de outra organização respondem 404", async ({ browser, isMobile }) => {
  test.skip(isMobile, "Isolamento HTTP não depende do viewport.");
  const contextA = await browser.newContext();
  const contextB = await browser.newContext();
  const pageA = await contextA.newPage();
  const pageB = await contextB.newPage();

  try {
    const teacherA = newTeacher("Lia");
    const teacherB = newTeacher("Rui");
    await signUp(pageA, teacherA);
    await completeOnboarding(pageA, teacherA);
    await signUp(pageB, teacherB);
    await completeOnboarding(pageB, teacherB);

    await pageA.goto("/alunos/novo");
    await pageA.getByLabel("Nome completo").fill("Aluno Secreto");
    await pageA.getByLabel("Telefone (WhatsApp)").fill("(11) 91234-5678");
    await pageA.getByRole("button", { name: "Cadastrar aluno" }).click();
    await expect(pageA).toHaveURL(/\/alunos\/[0-9a-f-]{36}$/);
    const studentPath = new URL(pageA.url()).pathname;

    await pageA.goto("/financeiro/nova");
    await pageA.getByLabel("Aluno", { exact: true }).selectOption({ index: 1 });
    await pageA.getByLabel("Descrição").fill("Cobrança secreta");
    await pageA.getByLabel("Valor (R$)").fill("90,00");
    await pageA.getByLabel("Vencimento").fill("2026-12-20");
    await pageA.getByRole("button", { name: "Criar cobrança" }).click();
    await expect(pageA).toHaveURL(/\/financeiro\/[0-9a-f-]{36}$/);
    const chargePath = new URL(pageA.url()).pathname;

    expect((await pageA.goto(studentPath))?.status()).toBe(200);
    for (const path of [studentPath, `${studentPath}/editar`]) {
      await expectNotFoundPage(pageB, path);
      await expect(pageB.getByText("Aluno Secreto")).toHaveCount(0);
      expect(await pageB.content()).not.toContain("Aluno Secreto");
    }

    await pageB.goto("/alunos?status=ALL&busca=Secreto");
    await expect(pageB.getByText("Aluno Secreto")).toHaveCount(0);

    expect((await pageA.goto(chargePath))?.status()).toBe(200);
    await expectNotFoundPage(pageB, chargePath);
    await expect(pageB.getByText("Cobrança secreta")).toHaveCount(0);
    expect(await pageB.content()).not.toContain("Cobrança secreta");
    await pageB.goto("/financeiro?busca=Secreto");
    await expect(pageB.getByText("Cobrança secreta")).toHaveCount(0);

    for (const path of [
      `/turmas/${randomUUID()}`,
      `/turmas/${randomUUID()}/editar`,
      `/aulas/${randomUUID()}`,
      `/aulas/${randomUUID()}/editar`,
      `/financeiro/${randomUUID()}`,
      "/alunos/nao-e-um-id",
      "/financeiro/nao-e-um-id",
    ]) {
      await expectNotFoundPage(pageB, path);
    }
  } finally {
    await contextA.close();
    await contextB.close();
  }
});

test("rotas operacionais exigem login", async ({ page }) => {
  for (const path of [
    "/alunos",
    "/turmas",
    "/aulas",
    "/cadastros",
    "/aulas/nova",
    "/financeiro",
    "/financeiro/nova",
  ]) {
    await page.goto(path);
    await expect(page, path).toHaveURL(/\/entrar/);
  }
});
