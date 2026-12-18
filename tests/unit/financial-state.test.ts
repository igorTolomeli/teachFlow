import { describe, expect, it } from "vitest";

import {
  paidCentsOf,
  remainingCentsOf,
  resolveChargeState,
} from "@/modules/financial/financial-state";
import {
  chargeInputSchema,
  chargePeriodSchema,
  overviewPeriodSchema,
  paymentInputSchema,
  voidPaymentSchema,
} from "@/modules/financial/financial.schemas";

describe("resolveChargeState", () => {
  const base = { amountCents: 30_000, dueDate: "2026-12-20", today: "2026-12-18" };

  it("marks an unpaid charge as pending before the due date", () => {
    expect(resolveChargeState({ ...base, paidCents: 0, canceled: false })).toEqual({
      status: "PENDING",
      paidCents: 0,
      remainingCents: 30_000,
      overdue: false,
    });
  });

  it("marks a partial payment and keeps the remaining balance", () => {
    expect(resolveChargeState({ ...base, paidCents: 10_000, canceled: false })).toMatchObject({
      status: "PARTIALLY_PAID",
      remainingCents: 20_000,
    });
  });

  it("marks a fully paid charge even after the due date", () => {
    expect(
      resolveChargeState({ ...base, paidCents: 30_000, today: "2026-12-21", canceled: false }),
    ).toMatchObject({ status: "PAID", remainingCents: 0, overdue: false });
  });

  it("does not treat the due date itself as overdue", () => {
    expect(
      resolveChargeState({ ...base, paidCents: 0, today: "2026-12-20", canceled: false }),
    ).toMatchObject({ status: "PENDING", overdue: false });
  });

  it("marks unpaid and partially paid charges as overdue after the due date", () => {
    expect(
      resolveChargeState({ ...base, paidCents: 0, today: "2026-12-21", canceled: false }),
    ).toMatchObject({ status: "OVERDUE", overdue: true, remainingCents: 30_000 });
    expect(
      resolveChargeState({ ...base, paidCents: 10_000, today: "2026-12-21", canceled: false }),
    ).toMatchObject({ status: "OVERDUE", overdue: true, remainingCents: 20_000 });
  });

  it("keeps canceled charges canceled even when overdue or partially paid", () => {
    expect(
      resolveChargeState({ ...base, paidCents: 10_000, today: "2026-12-21", canceled: true }),
    ).toMatchObject({ status: "CANCELED", overdue: false, remainingCents: 20_000 });
  });
});

describe("paidCentsOf", () => {
  it("ignores voided payments when computing the balance", () => {
    expect(
      paidCentsOf([
        { amountCents: 10_000, status: "CONFIRMED" },
        { amountCents: 5_000, status: "VOIDED" },
        { amountCents: 20_000, status: "CONFIRMED" },
      ]),
    ).toBe(30_000);
    expect(remainingCentsOf(30_000, 30_000)).toBe(0);
  });
});

describe("financial schemas", () => {
  it("stores charge and payment amounts as integer cents", () => {
    expect(
      chargeInputSchema.parse({
        studentId: "0193a0c0-0000-7000-8000-000000000001",
        description: "Mensalidade dezembro",
        amount: "300,00",
        dueDate: "2026-12-20",
      }),
    ).toMatchObject({ amount: 30_000, serviceId: null, classId: null, lessonId: null });

    expect(
      paymentInputSchema.parse({ amount: "100,50", paidOn: "2026-12-18", method: "PIX" }),
    ).toMatchObject({ amount: 10_050, method: "PIX", notes: null });
  });

  it("rejects zero, negative and invalid amounts", () => {
    expect(
      chargeInputSchema.safeParse({
        studentId: "0193a0c0-0000-7000-8000-000000000001",
        description: "Mensalidade",
        amount: "0",
        dueDate: "2026-12-20",
      }).success,
    ).toBe(false);
    expect(
      paymentInputSchema.safeParse({ amount: 0, paidOn: "2026-12-18", method: "CASH" }).success,
    ).toBe(false);
  });

  it("requires a void reason and a valid period", () => {
    expect(voidPaymentSchema.safeParse({ reason: "" }).success).toBe(false);
    expect(chargePeriodSchema.safeParse({ from: "2026-12-31", to: "2026-12-01" }).success).toBe(
      false,
    );
  });

  it("requires both dates for a custom overview period", () => {
    expect(overviewPeriodSchema.safeParse({ preset: "mes" }).success).toBe(true);
    expect(overviewPeriodSchema.safeParse({ preset: "custom" }).success).toBe(false);
    expect(
      overviewPeriodSchema.safeParse({
        preset: "custom",
        from: "2026-12-31",
        to: "2026-12-01",
      }).success,
    ).toBe(false);
  });
});
