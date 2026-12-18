import { expect, test } from "@playwright/test";

import { completeOnboarding, expectNoHorizontalScroll, newTeacher, signUp } from "./helpers";

test("mobile menu lists every module and closes after navigation", async ({ page, isMobile }) => {
  test.skip(!isMobile, "O menu lateral é a navegação do celular.");

  const teacher = newTeacher("Menu");
  await signUp(page, teacher);
  await completeOnboarding(page, teacher);
  await expect(page.getByRole("navigation", { name: "Principal" })).toBeHidden();

  await page.getByRole("button", { name: "Abrir menu" }).click();
  const drawer = page.getByRole("dialog");
  for (const name of ["Início", "Aulas", "Turmas", "Alunos", "Cadastros", "Financeiro", "Conta"]) {
    await expect(drawer.getByRole("link", { name })).toBeVisible();
  }
  await drawer.getByRole("link", { name: "Aulas" }).click();
  await expect(page).toHaveURL(/\/aulas/);
  await expect(drawer).toBeHidden();
  await expectNoHorizontalScroll(page);
});
