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

async function createCatalog(page: Page) {
  await page.goto("/cadastros");
  await page.locator("#modalidades").getByRole("button", { name: "Nova" }).click();
  await page.getByRole("dialog").getByLabel("Nome").fill("Futevôlei");
  await submitDialog(page, "Criar modalidade");
  await expect(page.locator("#modalidades")).toContainText("Futevôlei");

  for (const service of [
    { name: "Aula coletiva", format: "Coletivo", capacity: "4", price: "80,00" },
    { name: "Aula individual", format: "Individual", price: "150,00" },
  ]) {
    await page.locator("#servicos").getByRole("button", { name: "Novo" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Modalidade").selectOption({ label: "Futevôlei" });
    await dialog.getByLabel("Nome").fill(service.name);
    await dialog.getByLabel("Formato").selectOption({ label: service.format });
    if (service.capacity) await dialog.getByLabel("Capacidade (alunos)").fill(service.capacity);
    await dialog.getByLabel("Valor (R$)").fill(service.price);
    await submitDialog(page, "Criar serviço");
    await expect(page.locator("#servicos")).toContainText(service.name);
  }

  await page.locator("#locais").getByRole("button", { name: "Novo" }).click();
  await page.getByRole("dialog").getByLabel("Nome").fill("Arena E2E");
  await submitDialog(page, "Criar local");
  await expect(page.locator("#locais")).toContainText("Arena E2E");
}

async function createStudent(page: Page, name: string, phone: string) {
  await page.goto("/alunos/novo");
  await page.getByLabel("Nome completo").fill(name);
  await page.getByLabel("Telefone (WhatsApp)").fill(phone);
  await page.getByRole("button", { name: "Cadastrar aluno" }).click();
  await expect(page).toHaveURL(/\/alunos\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name })).toBeVisible();
  return page.url();
}

test("cadastros, aluno, turma, matrícula, agenda, reposição e presença", async ({
  page,
  isMobile,
}, testInfo) => {
  test.skip(isMobile, "O fluxo completo roda no desktop; o layout móvel é verificado abaixo.");
  test.setTimeout(180_000);
  const snapshot = (name: string) =>
    page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: true });

  const teacher = newTeacher("Gabi");
  await signUp(page, teacher);
  await completeOnboarding(page, teacher);
  await createCatalog(page);

  const anaUrl = await createStudent(page, "Ana E2E", "(21) 98765-4321");
  await page.goto("/alunos/novo");
  await page.getByLabel("Nome completo").fill("Outra Ana");
  await page.getByLabel("Telefone (WhatsApp)").fill("21 98765-4321");
  await page.getByRole("button", { name: "Cadastrar aluno" }).click();
  await expect(page.getByText("Este telefone já pertence a Ana E2E.")).toBeVisible();
  await expect(page).toHaveURL(/\/alunos\/novo$/);

  await page.goto("/alunos?busca=98765");
  await expect(page.getByRole("link", { name: /Ana E2E/ })).toBeVisible();

  // Turma toda a semana às 07:00: há aulas futuras qualquer que seja o dia do teste.
  await page.goto("/turmas/nova");
  await page.getByLabel("Nome da turma").fill("Turma Manhã E2E");
  await page.getByLabel("Serviço").selectOption({ label: "Futevôlei · Aula coletiva (coletivo)" });
  await page.getByLabel("Local").selectOption({ label: "Arena E2E" });
  for (const day of ["Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado", "Domingo"]) {
    await page.getByRole("checkbox", { name: day, exact: true }).check();
    await page.getByLabel(`Horário de ${day}`).fill("07:00");
  }
  await page.getByRole("button", { name: "Criar turma" }).click();
  await expect(page).toHaveURL(/\/turmas\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("heading", { name: "Turma Manhã E2E" })).toBeVisible();
  const classUrl = page.url();

  await page.getByRole("button", { name: "Matricular aluno" }).click();
  await page
    .getByRole("dialog")
    .getByLabel("Aluno")
    .selectOption({ label: "Ana E2E · +55 (21) 98765-4321" });
  await submitDialog(page, "Matricular");
  await expect(page.getByRole("link", { name: "Ana E2E", exact: true })).toBeVisible();
  await expect(page.getByText("1 matriculado(s).", { exact: false })).toBeVisible();
  await snapshot("turma");

  const tomorrow = localDate(1);
  await page.goto(`/aulas?view=dia&data=${tomorrow}`);
  const lessonLink = page.getByRole("link", { name: /Turma Manhã E2E/ });
  await expect(lessonLink).toBeVisible();
  await expect(lessonLink).toContainText("1/4");
  await page.goto(`/aulas?view=semana&data=${tomorrow}`);
  await snapshot("agenda-semana");
  await page.goto(`/aulas?view=mes&data=${tomorrow}`);
  await expect(page.getByRole("link", { name: /07:00 Turma Manhã E2E/ }).first()).toBeVisible();
  await snapshot("agenda-mes");

  await page.goto(`/aulas?view=dia&data=${tomorrow}`);
  await page.getByRole("link", { name: /Turma Manhã E2E/ }).click();
  await expect(page).toHaveURL(/\/aulas\/[0-9a-f-]{36}$/);
  await page.getByRole("button", { name: "Cancelar aula" }).click();
  await page.getByRole("dialog").getByLabel("Motivo (opcional)").fill("Chuva");
  await submitDialog(page, "Cancelar aula");
  await expect(page.getByText("Chuva", { exact: false })).toBeVisible();

  await page.getByRole("button", { name: "Agendar reposição" }).click();
  const makeup = page.getByRole("dialog");
  await makeup.getByLabel("Data").fill(localDate(2));
  await makeup.getByLabel("Início").fill("12:00");
  await makeup.getByRole("button", { name: "Agendar reposição" }).click();
  await expect(page.getByText("Repõe a aula de")).toBeVisible();
  await expect(page.getByRole("link", { name: "Ana E2E", exact: true })).toBeVisible();

  // Aula individual no passado para registrar presença.
  await page.goto(`/aulas/nova?data=${localDate(-1)}`);
  await page
    .getByLabel("Serviço")
    .selectOption({ label: "Futevôlei · Aula individual (individual)" });
  await page.getByLabel("Início").fill("10:00");
  await page.getByLabel("Local").selectOption({ label: "Arena E2E" });
  await page.getByLabel("Aluno").selectOption({ label: "Ana E2E · +55 (21) 98765-4321" });
  await page.getByRole("button", { name: "Agendar aula" }).click();
  await expect(page).toHaveURL(/\/aulas\/[0-9a-f-]{36}$/);

  const attendance = page.getByRole("group", { name: "Presença de Ana E2E" });
  await attendance.getByText("Presente", { exact: true }).click();
  await page.getByRole("button", { name: "Salvar presença" }).click();
  await expect(page.getByText("Presença salva.")).toBeVisible();
  await snapshot("aula-presenca");

  await page.goto(anaUrl);
  await expect(page.getByText("100%")).toBeVisible();
  await expect(page.getByRole("link", { name: /Aula individual.*Presente/ })).toBeVisible();
  await snapshot("aluno");
  await expect(page.getByRole("link", { name: "Turma Manhã E2E", exact: true })).toBeVisible();

  // Conflito: o mesmo horário da aula individual não aceita outra aula no mesmo local.
  await page.goto(`/aulas/nova?data=${localDate(-1)}`);
  await page
    .getByLabel("Serviço")
    .selectOption({ label: "Futevôlei · Aula individual (individual)" });
  await page.getByLabel("Início").fill("10:30");
  await page.getByLabel("Local").selectOption({ label: "Arena E2E" });
  await page.getByLabel("Aluno").selectOption({ label: "Ana E2E · +55 (21) 98765-4321" });
  await page.getByRole("button", { name: "Agendar aula" }).click();
  await expect(page.getByText(/O professor já tem/)).toBeVisible();
  await expect(page).toHaveURL(/\/aulas\/nova/);

  await page.goto(classUrl);
  await page
    .getByRole("listitem")
    .filter({ hasText: "desde" })
    .getByRole("button", { name: "Encerrar", exact: true })
    .click();
  await page.getByRole("dialog").getByLabel("Motivo (opcional)").fill("Mudou de horário");
  await submitDialog(page, "Encerrar matrícula");
  await expect(page.getByText("Nenhum aluno matriculado")).toBeVisible();
  await expect(page.getByText("Matrículas encerradas (1)")).toBeVisible();

  await page.goto("/painel");
  await expect(page.getByText("Alunos ativos")).toBeVisible();
  await expect(page.getByText("Aulas realizadas no mês")).toBeVisible();
  await snapshot("painel");
  await page.goto("/cadastros");
  await snapshot("cadastros");
});

test("telas operacionais sem rolagem horizontal", async ({ page }, testInfo) => {
  const teacher = newTeacher("Iara");
  await signUp(page, teacher);
  await completeOnboarding(page, teacher);
  for (const path of [
    "/painel",
    "/alunos",
    "/alunos/novo",
    "/turmas",
    "/turmas/nova",
    "/aulas",
    "/aulas?view=dia",
    "/aulas?view=mes",
    "/aulas/nova",
    "/cadastros",
    "/financeiro",
    "/financeiro/nova",
  ]) {
    const response = await page.goto(path);
    expect(response?.status(), path).toBe(200);
    await expectNoHorizontalScroll(page);
    const name = path.replace(/[^a-z]+/g, "-").replace(/^-|-$/g, "");
    await page.screenshot({ path: testInfo.outputPath(`${name}.png`), fullPage: true });
  }
});
