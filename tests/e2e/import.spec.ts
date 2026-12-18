import { expect, test } from "@playwright/test";

import { completeOnboarding, expectNoHorizontalScroll, newTeacher, signUp } from "./helpers";

test("upload, mapeamento, prévia, confirmação e relatório", async ({ page, isMobile }) => {
  test.skip(isMobile, "O fluxo completo de importação roda no desktop.");
  test.setTimeout(120_000);

  const teacher = newTeacher("Lia");
  await signUp(page, teacher);
  await completeOnboarding(page, teacher);

  await page.goto("/cadastros");
  await page.getByRole("link", { name: "Importar planilha" }).click();
  await expect(page).toHaveURL(/\/cadastros\/importar$/);
  await expect(page.getByRole("heading", { name: "Importar planilha" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Baixar modelo TeachFlow" })).toBeVisible();

  const modelo = await page.request.get("/cadastros/importar/modelo");
  expect(modelo.ok()).toBeTruthy();
  await page.locator("#arquivo").setInputFiles({
    name: "teachflow-modelo.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(await modelo.body()),
  });
  await expect(
    page.getByText("Arquivo lido. Confira o mapeamento antes de continuar."),
  ).toBeVisible({
    timeout: 20_000,
  });
  await expect(page.getByText("teachflow-modelo.xlsx")).toBeVisible();
  await expect(page.getByText("Mapeamento", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Ver prévia" }).click();
  await expect(page.getByText("Prévia", { exact: true })).toBeVisible();
  await expect(page.locator("#previa")).toBeInViewport();
  await expect(page.getByText("Ana Souza").first()).toBeVisible();
  await page.goto("/cadastros/importar");

  await page.locator("#arquivo").setInputFiles({
    name: "alunos.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Cliente,WhatsApp\nNara Import,21944441006\n", "utf8"),
  });

  await expect(page.getByText("Mapeamento", { exact: true })).toBeVisible();
  await expect(page.getByText("Resultado", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Ver prévia" }).click();
  await expect(page.getByText("Prévia", { exact: true })).toBeVisible();
  await expect(page.locator("#previa")).toBeInViewport();
  await expect(page.getByText("Nara Import")).toBeVisible();
  await page.getByRole("button", { name: "Importar agora" }).click();
  await expect(page.getByText("Resultado", { exact: true })).toBeVisible();
  await expect(page.getByText("Importados")).toBeVisible();
  await expect(page.getByRole("button", { name: "Baixar relatório" })).toBeVisible();

  await page.goto("/alunos");
  await expect(page.getByRole("link", { name: /Nara Import/ })).toBeVisible();
});

test("import page fits the viewport", async ({ page }) => {
  const teacher = newTeacher("Mel");
  await signUp(page, teacher);
  await completeOnboarding(page, teacher);
  await page.goto("/cadastros/importar");
  await expect(page.getByRole("heading", { name: "Importar planilha" })).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("upload e prévia no viewport atual", async ({ page }) => {
  const teacher = newTeacher("Ivo");
  await signUp(page, teacher);
  await completeOnboarding(page, teacher);
  await page.goto("/cadastros/importar");
  await page.locator("#arquivo").setInputFiles({
    name: "alunos.csv",
    mimeType: "text/csv",
    buffer: Buffer.from("Nome,Telefone\nLia Mobile,21933331007\n", "utf8"),
  });
  await expect(page.getByText("Mapeamento", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Ver prévia" }).click();
  await expect(page.getByText("Prévia", { exact: true })).toBeVisible();
  await expect(page.locator("#previa")).toBeInViewport();
  await expect(page.getByText("Lia Mobile")).toBeVisible();
  await expectNoHorizontalScroll(page);
});
