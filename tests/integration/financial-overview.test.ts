import { beforeEach, describe, expect, it } from "vitest";

import { prisma } from "@/lib/database/prisma";
import { toLocalDate } from "@/lib/local-time";
import {
  cancelCharge,
  createCharge,
  getChargeComposition,
  getFinancialOverview,
  getMonthlyReceipts,
  recordPayment,
  resolveOverviewRange,
  voidPayment,
} from "@/modules/financial/financial.service";
import type { OrganizationContext } from "@/modules/organizations/organization.service";

import { addStudent, createTenant, localDay } from "./fixtures";

describe("financial overview", () => {
  let context: OrganizationContext;
  let studentId: string;

  beforeEach(async () => {
    context = await createTenant("Arena Indicadores");
    studentId = (await addStudent(context, "Ana")).id;
  });

  function charge(overrides: Record<string, unknown> = {}) {
    return createCharge(context, {
      studentId,
      description: "Mensalidade",
      amount: "300,00",
      dueDate: localDay(context, 5),
      ...overrides,
    });
  }

  it("resolves preset ranges from the organization calendar", () => {
    const today = localDay(context, 0);
    expect(resolveOverviewRange(today, { preset: "mes" })).toMatchObject({
      preset: "mes",
      from: `${today.slice(0, 7)}-01`,
      to: today,
    });
    expect(resolveOverviewRange(today, { preset: "3m" }).from < today).toBe(true);
  });

  it("counts confirmed payments in the period and ignores voids and partial overcount", async () => {
    const created = await charge();
    const paid = await recordPayment(context, created.id, {
      amount: "100,00",
      paidOn: localDay(context, 0),
      method: "PIX",
    });
    await recordPayment(context, created.id, {
      amount: "50,00",
      paidOn: localDay(context, 0),
      method: "CASH",
    });
    await voidPayment(context, paid.payments[0].id, { reason: "Pix devolvido" });

    const overview = await getFinancialOverview(context, { preset: "mes" });
    expect(overview.receivedCents).toBe(5_000);
    expect(overview.openCents).toBe(25_000);
    expect(overview.chargedCents).toBe(30_000);
  });

  it("keeps overdue as a subset of the current open balance", async () => {
    await charge({ dueDate: localDay(context, -2), amount: "80,00", description: "Atrasada" });
    await charge({ dueDate: localDay(context, 0), amount: "40,00", description: "Hoje" });
    const future = await charge({
      dueDate: localDay(context, 10),
      amount: "20,00",
      description: "Futura",
    });
    await recordPayment(context, future.id, {
      amount: "10,00",
      paidOn: localDay(context, 0),
      method: "PIX",
    });

    const overview = await getFinancialOverview(context, { preset: "mes" });
    expect(overview.overdueCents).toBe(8_000);
    expect(overview.openCents).toBe(13_000);
    expect(overview.overdueCents).toBeLessThanOrEqual(overview.openCents);
  });

  it("excludes canceled charges from open balance, charged total and composition", async () => {
    const canceled = await charge({ amount: "70,00", description: "Cancelar" });
    await cancelCharge(context, canceled.id, { reason: "Desistiu" });
    const active = await charge({ amount: "30,00", description: "Ativa" });
    await recordPayment(context, active.id, {
      amount: "10,00",
      paidOn: localDay(context, 0),
      method: "PIX",
    });

    const today = localDay(context, 0);
    const overview = await getFinancialOverview(context, {
      preset: "custom",
      from: today,
      to: today,
    });
    expect(overview.chargedCents).toBe(3_000);
    expect(overview.openCents).toBe(2_000);

    const composition = await getChargeComposition(context, { from: today, to: today });
    expect(composition.chargeCount).toBe(1);
    expect(composition.receivedCents).toBe(1_000);
    expect(composition.remainingCents).toBe(2_000);
    expect(composition.totalCents).toBe(composition.receivedCents + composition.remainingCents);
  });

  it("groups receipts by the organization month and fills months without payments", async () => {
    const created = await charge();
    const paid = await recordPayment(context, created.id, {
      amount: "100,00",
      paidOn: localDay(context, 0),
      method: "PIX",
    });
    await prisma.payment.update({
      where: { id: paid.payments[0].id },
      data: { paidAt: new Date("2026-12-01T02:30:00.000Z") },
    });

    const months = await getMonthlyReceipts(context);
    expect(months).toHaveLength(12);
    expect(months.filter((month) => month.receivedCents === 0).length).toBeGreaterThan(0);
    const local = toLocalDate(new Date("2026-12-01T02:30:00.000Z"), context.organization.timezone);
    expect(local).toBe("2026-11-30");
    expect(months.find((month) => month.month === local.slice(0, 7))?.receivedCents).toBe(10_000);
  });

  it("includes the period bounds and excludes the day before the start", async () => {
    const created = await charge();
    const inside = await recordPayment(context, created.id, {
      amount: "40,00",
      paidOn: localDay(context, 0),
      method: "PIX",
    });
    await prisma.payment.update({
      where: { id: inside.payments[0].id },
      data: { paidAt: new Date(`${localDay(context, 0)}T15:00:00.000Z`) },
    });

    const from = localDay(context, 0);
    const overview = await getFinancialOverview(context, { preset: "custom", from, to: from });
    expect(overview.receivedCents).toBe(4_000);

    const previous = await getFinancialOverview(context, {
      preset: "custom",
      from: localDay(context, -2),
      to: localDay(context, -1),
    });
    expect(previous.receivedCents).toBe(0);
  });
});
