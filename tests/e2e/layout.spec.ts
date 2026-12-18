import { expect, test } from "@playwright/test";

import { completeOnboarding, expectNoHorizontalScroll, newTeacher, signUp } from "./helpers";

test("navigation adapts to the viewport without horizontal scroll", async ({
  page,
  isMobile,
}, testInfo) => {
  for (const path of ["/entrar", "/cadastro"]) {
    await page.goto(path);
    await expectNoHorizontalScroll(page);
  }
  await page.screenshot({ path: testInfo.outputPath("cadastro.png"), fullPage: true });

  const teacher = newTeacher("Edu");
  await signUp(page, teacher);
  await expectNoHorizontalScroll(page);
  await completeOnboarding(page, teacher);

  const nav = page.getByRole("navigation", { name: "Principal" });
  await expect(nav).toBeVisible({ visible: !isMobile });
  if (!isMobile) {
    await expect(nav.getByRole("link", { name: "Início" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("button", { name: "Abrir menu" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Cadastros" })).toBeVisible();
  }
  await expectNoHorizontalScroll(page);

  if (isMobile) {
    await expect(page.getByRole("button", { name: "Abrir menu" })).toBeVisible();
    await page.getByRole("button", { name: "Abrir menu" }).click();
    const drawer = page.getByRole("dialog");
    const modules = drawer.getByRole("navigation", { name: "Módulos" });
    await expect(modules.getByRole("link", { name: "Início" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(modules.getByRole("link", { name: "Conta" })).toBeVisible();
    await expect(modules.getByRole("link", { name: "Cadastros" })).toBeVisible();
    await expect(modules.getByRole("link", { name: "Financeiro" })).toBeVisible();
    await modules.getByRole("link", { name: "Conta" }).click();
    await expect(page).toHaveURL(/\/conta$/);
    await expect(drawer).toBeHidden();
  }

  await page.goto("/conta");
  await expectNoHorizontalScroll(page);
});
