import { expect, test, type Page } from "@playwright/test";

import { completeOnboarding, expectNoHorizontalScroll, newTeacher, signUp } from "./helpers";

const TIME_ZONE = "America/Sao_Paulo";

function localDate(offsetDays: number) {
  const instant = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE }).format(instant);
}

async function submitDialog(page: Page, button: string) {
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: button }).click();
  await expect(dialog).toBeHidden();
}

async function createStudent(page: Page, name: string, phone: string) {
  await page.goto("/alunos/novo");
  await page.getByLabel("Nome completo").fill(name);
  await page.getByLabel("Telefone (WhatsApp)").fill(phone);
  await page.getByRole("button", { name: "Cadastrar aluno" }).click();
  await expect(page).toHaveURL(/\/alunos\/[0-9a-f-]{36}$/);
  return page.url();
}

test("listagem, cobrança, pagamento, saldo, cancelamento e estorno", async ({ page, isMobile }) => {
  test.skip(isMobile, "O fluxo financeiro completo roda no desktop.");
  test.setTimeout(180_000);

  const teacher = newTeacher("Nina");
  await signUp(page, teacher);
  await completeOnboarding(page, teacher);
  const studentUrl = await createStudent(page, "Aluno Financeiro", "(21) 98888-1111");

  await page.goto("/financeiro");
  await expect(page.getByRole("heading", { name: "Financeiro" })).toBeVisible();
  await expect(page.getByText("Nenhuma cobrança neste período")).toBeVisible();

  await page.getByRole("link", { name: "Nova cobrança" }).first().click();
  await expect(page).toHaveURL(/\/financeiro\/nova$/);
  await page.getByLabel("Aluno", { exact: true }).selectOption({ index: 1 });
  await page.getByLabel("Descrição").fill("Mensalidade E2E");
  await page.getByLabel("Valor (R$)").fill("300,00");
  await page.getByLabel("Vencimento").fill(localDate(5));
  await page.getByRole("button", { name: "Criar cobrança" }).click();
  await expect(page).toHaveURL(/\/financeiro\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Mensalidade E2E" })).toBeVisible();
  await expect(page.getByText("Pendente")).toBeVisible();
  await expect(page.getByText(/300,00/).first()).toBeVisible();

  await page.goto("/financeiro");
  await expect(page.getByRole("link", { name: /Aluno Financeiro/ })).toBeVisible();
  await expect(page.getByText("Mensalidade E2E")).toBeVisible();

  await page.getByLabel("Buscar por nome do aluno").fill("Financeiro");
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page.getByText("Mensalidade E2E")).toBeVisible();
  await page.getByLabel("Buscar por nome do aluno").fill("Inexistente");
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page.getByText("Nenhuma cobrança encontrada")).toBeVisible();

  await page.goto("/financeiro");
  await page.getByRole("link", { name: /Aluno Financeiro/ }).click();
  await expect(page.getByRole("heading", { name: "Mensalidade E2E" })).toBeVisible();

  await page.getByRole("button", { name: "Registrar pagamento" }).click();
  await page.getByRole("dialog").getByLabel("Valor (R$)").fill("100,00");
  await page.getByRole("dialog").getByLabel("Data").fill(localDate(0));
  await page.getByRole("dialog").getByLabel("Forma de pagamento").selectOption("PIX");
  await submitDialog(page, "Registrar pagamento");
  await expect(page.getByText("Parcialmente paga")).toBeVisible();
  await expect(page.getByText(/200,00/).first()).toBeVisible();
  await expect(page.getByText("Pix")).toBeVisible();

  await page.getByRole("button", { name: "Registrar pagamento" }).click();
  await page.getByRole("dialog").getByLabel("Valor (R$)").fill("200,00");
  await page.getByRole("dialog").getByLabel("Forma de pagamento").selectOption("CASH");
  await submitDialog(page, "Registrar pagamento");
  await expect(page.getByText("Paga", { exact: true })).toBeVisible();
  await expect(page.getByText("Dinheiro")).toBeVisible();

  await page.getByRole("button", { name: "Estornar" }).first().click();
  await page.getByRole("dialog").getByRole("button", { name: "Estornar pagamento" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByText("Use pelo menos 2 caracteres.")).toBeVisible();
  await page.getByRole("dialog").getByLabel("Motivo").fill("Pix devolvido");
  await submitDialog(page, "Estornar pagamento");
  await expect(page.getByText("Estornado", { exact: true })).toBeVisible();
  await expect(page.getByText("Pix devolvido")).toBeVisible();
  await expect(page.getByText(new RegExp(`Pix devolvido · ${teacher.name}`))).toBeVisible();

  await page.getByRole("button", { name: "Estornar" }).click();
  await page.getByRole("dialog").getByLabel("Motivo").fill("Pagamento duplicado");
  await submitDialog(page, "Estornar pagamento");
  await expect(page.getByText("Pendente")).toBeVisible();

  await page.getByRole("button", { name: "Cancelar cobrança" }).click();
  await submitDialog(page, "Cancelar cobrança");
  await expect(page.getByText("Cancelada", { exact: true })).toBeVisible();

  await page.goto(studentUrl);
  await expect(page.getByText("Cobranças, pagamentos e saldo deste aluno.")).toBeVisible();
  await expect(page.getByRole("link", { name: /Mensalidade E2E/ }).first()).toBeVisible();
  await expect(page.getByText("Nenhuma cobrança em aberto")).toBeVisible();
  await expect(page.getByText("Histórico de pagamentos")).toBeVisible();
});

test("indicadores, filtros de período e resumo do painel", async ({ page, isMobile }) => {
  test.skip(isMobile, "O fluxo financeiro completo roda no desktop.");
  const teacher = newTeacher("Lia");
  await signUp(page, teacher);
  await completeOnboarding(page, teacher);
  await createStudent(page, "Aluno Indicador", "(21) 97777-2222");

  await page.goto("/financeiro/nova");
  await page.getByLabel("Aluno", { exact: true }).selectOption({ index: 1 });
  await page.getByLabel("Descrição").fill("Indicador E2E");
  await page.getByLabel("Valor (R$)").fill("200,00");
  await page.getByLabel("Vencimento").fill(localDate(3));
  await page.getByRole("button", { name: "Criar cobrança" }).click();
  await expect(page).toHaveURL(/\/financeiro\/[0-9a-f-]{36}$/);

  await page.getByRole("button", { name: "Registrar pagamento" }).click();
  await page.getByRole("dialog").getByLabel("Valor (R$)").fill("80,00");
  await page.getByRole("dialog").getByLabel("Data").fill(localDate(0));
  await page.getByRole("dialog").getByLabel("Forma de pagamento").selectOption("PIX");
  await submitDialog(page, "Registrar pagamento");

  await page.goto("/financeiro");
  await expect(page.getByText("Recebido no período", { exact: true })).toBeVisible();
  await expect(page.getByText("Em aberto", { exact: true })).toBeVisible();
  await expect(page.getByText("Vencido", { exact: true })).toBeVisible();
  await expect(page.getByText("Cobrado no período", { exact: true })).toBeVisible();
  await expect(page.getByText("Evolução dos recebimentos")).toBeVisible();
  await expect(page.getByText("Recebido x falta receber")).toBeVisible();
  await expect(page.getByText(/80,00/).first()).toBeVisible();
  await expect(page.getByText(/120,00/).first()).toBeVisible();

  await page.getByLabel("Período dos indicadores").selectOption("12m");
  await page.getByRole("button", { name: "Atualizar indicadores" }).click();
  await expect(page).toHaveURL(/periodo=12m/);
  await expect(page.getByText("Evolução dos recebimentos")).toBeVisible();

  await page.goto("/painel");
  await expect(page.getByText("Recebido neste mês")).toBeVisible();
  await expect(page.getByText("R$ 80,00").first()).toBeVisible();
  await expect(page.getByText("R$ 120,00").first()).toBeVisible();
  await expect(page.getByRole("link", { name: "Ver financeiro" })).toBeVisible();
  await page.getByRole("link", { name: "Ver financeiro" }).click();
  await expect(page).toHaveURL(/\/financeiro$/);
});

test("telas financeiras sem rolagem horizontal", async ({ page }) => {
  const teacher = newTeacher("Otto");
  await signUp(page, teacher);
  await completeOnboarding(page, teacher);
  for (const path of ["/financeiro", "/financeiro/nova"]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expectNoHorizontalScroll(page);
  }
});
