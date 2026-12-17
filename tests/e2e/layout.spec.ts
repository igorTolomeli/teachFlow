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
  await expect(nav).toBeVisible();
  await expect(nav.getByRole("link", { name: "Início" })).toHaveAttribute("aria-current", "page");
  await expect(nav.getByRole("link", { name: "Conta" })).toBeVisible({ visible: isMobile });
  await expectNoHorizontalScroll(page);

  await page.goto("/conta");
  await expectNoHorizontalScroll(page);
});
