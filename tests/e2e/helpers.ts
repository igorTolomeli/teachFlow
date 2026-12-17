import { randomUUID } from "node:crypto";

import { expect, type Page } from "@playwright/test";

export type TestTeacher = {
  name: string;
  email: string;
  password: string;
  organizationName: string;
};

export function newTeacher(label: string): TestTeacher {
  const id = randomUUID().slice(0, 8);
  return {
    name: `${label} Professor`,
    email: `${label.toLowerCase()}-${id}@teachflow.test`,
    password: `senha-${randomUUID()}`,
    organizationName: `Futevôlei ${label} ${id}`,
  };
}

export async function signUp(page: Page, teacher: TestTeacher) {
  await page.goto("/cadastro");
  await page.getByLabel("Nome", { exact: true }).fill(teacher.name);
  await page.getByLabel("E-mail").fill(teacher.email);
  await page.getByLabel("Senha", { exact: true }).fill(teacher.password);
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
}

export async function completeOnboarding(page: Page, teacher: TestTeacher) {
  await page.getByLabel("Nome da organização").fill(teacher.organizationName);
  await page.getByRole("button", { name: "Concluir e acessar o painel" }).click();
  await expect(page).toHaveURL(/\/painel$/);
}

export async function signIn(page: Page, teacher: Pick<TestTeacher, "email" | "password">) {
  await page.getByLabel("E-mail").fill(teacher.email);
  await page.getByLabel("Senha", { exact: true }).fill(teacher.password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
}

export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}
