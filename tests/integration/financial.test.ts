import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { prisma } from "@/lib/database/prisma";
import {
  calculatePendingBalance,
  cancelCharge,
  createCharge,
  determineChargeStatus,
  getCharge,
  getPayment,
  getStudentFinancialSummary,
  listChargesByPeriod,
  listChargesByStudent,
  listPayments,
  recordPayment,
  voidPayment,
} from "@/modules/financial/financial.service";
import type { OrganizationContext } from "@/modules/organizations/organization.service";

import {
  addStudent,
  addTeacher,
  createCatalog,
  createTenant,
  expectDomainError,
  localDay,
} from "./fixtures";

type Catalog = Awaited<ReturnType<typeof createCatalog>>;

describe("financial core", () => {
  let context: OrganizationContext;
  let catalog: Catalog;
  let studentId: string;

  beforeEach(async () => {
    context = await createTenant("Arena Financeiro");
    catalog = await createCatalog(context);
    studentId = (await addStudent(context, "Ana")).id;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function charge(overrides: Record<string, unknown> = {}) {
    return createCharge(context, {
      studentId,
      description: "Mensalidade dezembro",
      amount: "300,00",
      dueDate: localDay(context, 5),
      serviceId: catalog.group.id,
      ...overrides,
    });
  }

  it("creates a charge with remaining balance equal to the total", async () => {
    const created = await charge({
      classId: null,
      lessonId: null,
      notes: "Primeira mensalidade",
    });
    expect(created).toMatchObject({
      studentId,
      amountCents: 30_000,
      paidCents: 0,
      remainingCents: 30_000,
      status: "PENDING",
      overdue: false,
      serviceId: catalog.group.id,
    });
    expect(await calculatePendingBalance(context, created.id)).toBe(30_000);
    expect(await determineChargeStatus(context, created.id)).toBe("PENDING");
  });

  it("records a full payment and marks the charge as paid", async () => {
    const created = await charge();
    const paid = await recordPayment(context, created.id, {
      amount: "300,00",
      paidOn: localDay(context, 0),
      method: "PIX",
    });
    expect(paid).toMatchObject({ status: "PAID", paidCents: 30_000, remainingCents: 0 });
    expect(paid.payments).toHaveLength(1);
    expect(paid.payments[0]).toMatchObject({
      amountCents: 30_000,
      method: "PIX",
      status: "CONFIRMED",
    });
    expect(await getPayment(context, paid.payments[0].id)).toMatchObject({
      chargeId: created.id,
      amountCents: 30_000,
    });
  });

  it("accepts partial and multiple payments and tracks the remaining balance", async () => {
    const created = await charge();
    const first = await recordPayment(context, created.id, {
      amount: "100,00",
      paidOn: localDay(context, 0),
      method: "CASH",
    });
    expect(first).toMatchObject({
      status: "PARTIALLY_PAID",
      paidCents: 10_000,
      remainingCents: 20_000,
    });

    const second = await recordPayment(context, created.id, {
      amount: 20_000,
      paidOn: localDay(context, 0),
      method: "TRANSFER",
    });
    expect(second).toMatchObject({ status: "PAID", paidCents: 30_000, remainingCents: 0 });
    expect((await listPayments(context, created.id)).map((payment) => payment.amountCents)).toEqual(
      [10_000, 20_000],
    );
  });

  it("rejects a payment above the remaining balance and keeps the previous payments", async () => {
    const created = await charge();
    await recordPayment(context, created.id, {
      amount: "100,00",
      paidOn: localDay(context, 0),
      method: "PIX",
    });
    await expectDomainError(
      recordPayment(context, created.id, {
        amount: "200,01",
        paidOn: localDay(context, 0),
        method: "PIX",
      }),
      "PAYMENT_EXCEEDS_BALANCE",
    );
    const current = await getCharge(context, created.id);
    expect(current).toMatchObject({
      paidCents: 10_000,
      remainingCents: 20_000,
      status: "PARTIALLY_PAID",
    });
    expect(current.payments).toHaveLength(1);
  });

  it("identifies overdue charges after the due date in the organization calendar", async () => {
    const overdue = await charge({ dueDate: localDay(context, -1) });
    expect(overdue.status).toBe("OVERDUE");
    expect(overdue.overdue).toBe(true);

    await recordPayment(context, overdue.id, {
      amount: "50,00",
      paidOn: localDay(context, 0),
      method: "PIX",
    });
    expect(await determineChargeStatus(context, overdue.id)).toBe("OVERDUE");

    const dueToday = await charge({ dueDate: localDay(context, 0), description: "Vence hoje" });
    expect(dueToday.status).toBe("PENDING");
  });

  it("decides overdue from the organization local date, not from UTC", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-18T02:30:00.000Z"));

    const dueOnLocalToday = await charge({
      dueDate: "2026-12-17",
      description: "Vence no dia local",
    });
    expect(dueOnLocalToday.status).toBe("PENDING");
    expect(dueOnLocalToday.overdue).toBe(false);

    await prisma.organization.update({
      where: { id: context.organization.id },
      data: { timezone: "Pacific/Kiritimati" },
    });
    const kiritimati = {
      ...context,
      organization: { ...context.organization, timezone: "Pacific/Kiritimati" },
    };
    expect(await determineChargeStatus(kiritimati, dueOnLocalToday.id)).toBe("OVERDUE");
  });

  it("cancels unpaid or partial charges and blocks payments afterwards", async () => {
    const created = await charge();
    await recordPayment(context, created.id, {
      amount: "100,00",
      paidOn: localDay(context, 0),
      method: "CASH",
    });
    const canceled = await cancelCharge(context, created.id, { reason: "Aluno desistiu" });
    expect(canceled).toMatchObject({
      status: "CANCELED",
      remainingCents: 20_000,
      cancelReason: "Aluno desistiu",
    });
    await expectDomainError(
      recordPayment(context, created.id, {
        amount: "50,00",
        paidOn: localDay(context, 0),
        method: "PIX",
      }),
      "CHARGE_CANCELED",
    );
  });

  it("does not cancel a fully paid charge", async () => {
    const created = await charge();
    await recordPayment(context, created.id, {
      amount: "300,00",
      paidOn: localDay(context, 0),
      method: "CARD",
    });
    await expectDomainError(cancelCharge(context, created.id, {}), "CHARGE_ALREADY_PAID");
  });

  it("voids a confirmed payment without deleting it and restores the balance", async () => {
    const created = await charge();
    const paid = await recordPayment(context, created.id, {
      amount: "300,00",
      paidOn: localDay(context, 0),
      method: "PIX",
    });
    const paymentId = paid.payments[0].id;
    const voided = await voidPayment(context, paymentId, { reason: "Pix devolvido" });
    expect(voided).toMatchObject({ status: "PENDING", paidCents: 0, remainingCents: 30_000 });
    expect(voided.payments[0]).toMatchObject({
      id: paymentId,
      status: "VOIDED",
      voidReason: "Pix devolvido",
      voidedByMembershipId: context.membershipId,
      voidedByName: "Professor Arena Financeiro",
    });
    expect(voided.payments[0].voidedAt).toBeInstanceOf(Date);
    expect(await prisma.payment.count({ where: { id: paymentId } })).toBe(1);
    await expectDomainError(
      voidPayment(context, paymentId, { reason: "De novo" }),
      "PAYMENT_ALREADY_VOIDED",
    );
    expect(await getPayment(context, paymentId)).toMatchObject({
      status: "VOIDED",
      voidReason: "Pix devolvido",
      voidedByMembershipId: context.membershipId,
    });
  });

  it("records the authenticated membership as the void actor", async () => {
    const teacherMembershipId = await addTeacher(context, "Professor Estorno");
    const teacherContext = { ...context, membershipId: teacherMembershipId };
    const created = await charge();
    const paid = await recordPayment(context, created.id, {
      amount: "300,00",
      paidOn: localDay(context, 0),
      method: "PIX",
    });
    const voided = await voidPayment(teacherContext, paid.payments[0].id, {
      reason: "Cobrança indevida",
    });
    expect(voided.payments[0].voidedByMembershipId).toBe(teacherMembershipId);
    expect(voided.payments[0].voidedByMembershipId).not.toBe(context.membershipId);

    const membership = await prisma.organizationMembership.findUnique({
      where: { id: teacherMembershipId },
    });
    expect(membership?.organizationId).toBe(context.organization.id);
  });

  it("keeps void audit data when a membership cannot be removed", async () => {
    const created = await charge();
    const paid = await recordPayment(context, created.id, {
      amount: "300,00",
      paidOn: localDay(context, 0),
      method: "PIX",
    });
    const paymentId = paid.payments[0].id;
    await voidPayment(context, paymentId, { reason: "Pix devolvido" });

    await expect(
      prisma.organizationMembership.delete({ where: { id: context.membershipId } }),
    ).rejects.toThrow();

    const stored = await prisma.payment.findUniqueOrThrow({ where: { id: paymentId } });
    expect(stored).toMatchObject({
      status: "VOIDED",
      voidReason: "Pix devolvido",
      voidedByMembershipId: context.membershipId,
    });
    expect(stored.voidedAt).toBeInstanceOf(Date);
    expect(await prisma.organizationMembership.count({ where: { id: context.membershipId } })).toBe(
      1,
    );
  });

  it("lists charges by student and by due-date period", async () => {
    const other = await addStudent(context, "Bruno");
    const first = await charge({ dueDate: localDay(context, 2) });
    await charge({ studentId: other.id, dueDate: localDay(context, 2), description: "Bruno" });
    await charge({ dueDate: localDay(context, 20), description: "Janeiro" });

    const byStudent = await listChargesByStudent(context, studentId);
    expect(byStudent.charges.map((item) => item.id)).toContain(first.id);
    expect(byStudent.charges.every((item) => item.studentId === studentId)).toBe(true);

    const period = await listChargesByPeriod(context, {
      from: localDay(context, 0),
      to: localDay(context, 7),
    });
    expect(period.charges).toHaveLength(2);
    expect(period.charges.every((item) => item.description !== "Janeiro")).toBe(true);

    const pending = await listChargesByPeriod(context, {
      from: localDay(context, 0),
      to: localDay(context, 7),
      status: "PENDING",
    });
    expect(pending.charges).toHaveLength(2);
    expect(pending.charges.every((item) => item.status === "PENDING")).toBe(true);

    const byName = await listChargesByPeriod(context, {
      from: localDay(context, 0),
      to: localDay(context, 7),
      query: "bru",
    });
    expect(byName.charges).toHaveLength(1);
    expect(byName.charges[0].student.name).toBe("Bruno");

    const byDueDate = await listChargesByPeriod(context, {
      from: localDay(context, 0),
      to: localDay(context, 30),
      dueDate: localDay(context, 20),
    });
    expect(byDueDate.charges).toHaveLength(1);
    expect(byDueDate.charges[0].description).toBe("Janeiro");
  });

  it("summarizes a student's charges, balance and payment history", async () => {
    const created = await charge();
    await recordPayment(context, created.id, {
      amount: "100,00",
      paidOn: localDay(context, 0),
      method: "PIX",
    });
    await charge({ dueDate: localDay(context, -2), description: "Atrasada", amount: "50,00" });

    const summary = await getStudentFinancialSummary(context, studentId);
    expect(summary.chargeCount).toBe(2);
    expect(summary.paidCents).toBe(10_000);
    expect(summary.remainingCents).toBe(25_000);
    expect(summary.openCharges).toHaveLength(2);
    expect(summary.overdueCharges).toHaveLength(1);
    expect(summary.payments).toHaveLength(1);
    expect(summary.payments[0]).toMatchObject({
      amountCents: 10_000,
      chargeDescription: "Mensalidade dezembro",
    });
  });

  it("never lets concurrent payments exceed the charge total", async () => {
    const created = await charge();
    const results = await Promise.allSettled(
      [1, 2, 3].map(() =>
        recordPayment(context, created.id, {
          amount: "200,00",
          paidOn: localDay(context, 0),
          method: "PIX",
        }),
      ),
    );
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const current = await getCharge(context, created.id);
    expect(current.paidCents).toBe(20_000);
    expect(current.remainingCents).toBe(10_000);
    expect(current.payments.filter((payment) => payment.status === "CONFIRMED")).toHaveLength(1);
  });
});
