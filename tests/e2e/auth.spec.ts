import { expect, test } from "@playwright/test";

import { completeOnboarding, newTeacher, signIn, signUp } from "./helpers";

test("protected pages redirect visitors to the sign-in page", async ({ page }) => {
  await page.goto("/painel");
  await expect(page).toHaveURL(/\/entrar\?next=%2Fpainel$/);

  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/entrar\?next=%2Fonboarding$/);
});

test("teacher signs up, onboards, signs out and signs back in", async ({ page }, testInfo) => {
  const teacher = newTeacher("Ana");

  await signUp(page, teacher);
  await expect(
    page.getByRole("heading", { name: "Olá, Ana! Vamos configurar sua organização" }),
  ).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("onboarding.png"), fullPage: true });

  await completeOnboarding(page, teacher);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Ana");
  await expect(page.getByText(`Resumo da operação de ${teacher.organizationName}.`)).toBeVisible();
  await expect(page.getByText("Nenhuma aula agendada")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("painel.png"), fullPage: true });

  await page.reload();
  await expect(page).toHaveURL(/\/painel$/);

  await page.goto("/onboarding");
  await expect(page).toHaveURL(/\/painel$/);

  await page.goto("/conta");
  await expect(page.getByText(teacher.email)).toBeVisible();
  await expect(page.getByText("Proprietário")).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath("conta.png"), fullPage: true });

  await page.getByRole("button", { name: "Sair da conta" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Sair", exact: true }).click();
  await expect(page).toHaveURL(/\/entrar$/);

  await page.goto("/painel");
  await expect(page).toHaveURL(/\/entrar\?next=%2Fpainel$/);

  await signIn(page, teacher);
  await expect(page).toHaveURL(/\/painel$/);
  await expect(page.getByText(`Resumo da operação de ${teacher.organizationName}.`)).toBeVisible();
});

test("wrong password shows an error and keeps the visitor signed out", async ({ page }) => {
  const teacher = newTeacher("Bia");
  await signUp(page, teacher);
  await page.context().clearCookies();

  await page.goto("/entrar");
  await signIn(page, { email: teacher.email, password: "senha-incorreta-123" });
  await expect(page.getByText("E-mail ou senha incorretos.")).toBeVisible();
  await expect(page).toHaveURL(/\/entrar$/);
});

test("sign-up form validates input before submitting", async ({ page }) => {
  await page.goto("/cadastro");
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page.getByText("Informe seu nome completo.")).toBeVisible();
  await expect(page.getByText("Informe um e-mail válido.")).toBeVisible();
  await expect(page.getByText("A senha deve ter pelo menos 8 caracteres.")).toBeVisible();
  await expect(page).toHaveURL(/\/cadastro$/);
});
