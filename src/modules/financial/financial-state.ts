import type { PaymentStatus } from "@/generated/prisma/enums";
import type { LocalDate } from "@/lib/local-time";

export const CHARGE_STATUSES = [
  "PENDING",
  "PARTIALLY_PAID",
  "PAID",
  "OVERDUE",
  "CANCELED",
] as const;

export type ChargeStatus = (typeof CHARGE_STATUSES)[number];

export type ChargePaymentAmount = {
  amountCents: number;
  status: PaymentStatus;
};

export type ChargeState = {
  status: ChargeStatus;
  paidCents: number;
  remainingCents: number;
  overdue: boolean;
};

/** Sum of confirmed payments only; voided payments stay in history and do not count. */
export function paidCentsOf(payments: readonly ChargePaymentAmount[]): number {
  return payments.reduce(
    (sum, payment) => (payment.status === "CONFIRMED" ? sum + payment.amountCents : sum),
    0,
  );
}

export function remainingCentsOf(amountCents: number, paidCents: number): number {
  return Math.max(0, amountCents - paidCents);
}

/**
 * Single domain rule for the financial situation of a charge.
 * Precedence: canceled → paid → overdue → partially paid → pending.
 * A charge is overdue only after its due date in the organization's calendar;
 * the due date itself is still pending or partially paid.
 */
export function resolveChargeState(input: {
  amountCents: number;
  paidCents: number;
  dueDate: LocalDate;
  today: LocalDate;
  canceled: boolean;
}): ChargeState {
  const remainingCents = remainingCentsOf(input.amountCents, input.paidCents);
  const overdue = !input.canceled && remainingCents > 0 && input.today > input.dueDate;

  let status: ChargeStatus;
  if (input.canceled) status = "CANCELED";
  else if (remainingCents === 0) status = "PAID";
  else if (overdue) status = "OVERDUE";
  else if (input.paidCents > 0) status = "PARTIALLY_PAID";
  else status = "PENDING";

  return { status, paidCents: input.paidCents, remainingCents, overdue };
}
