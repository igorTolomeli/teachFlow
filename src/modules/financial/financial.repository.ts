import "server-only";

import type { PaymentMethod, Prisma } from "@/generated/prisma/client";
import { prisma, type Db } from "@/lib/database/prisma";

const paymentSelect = {
  id: true,
  chargeId: true,
  amountCents: true,
  paidAt: true,
  method: true,
  notes: true,
  status: true,
  voidedAt: true,
  voidReason: true,
  voidedByMembershipId: true,
  voidedBy: { select: { user: { select: { name: true } } } },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.PaymentSelect;

const chargeSelect = {
  id: true,
  studentId: true,
  description: true,
  amountCents: true,
  dueDate: true,
  notes: true,
  serviceId: true,
  classId: true,
  lessonId: true,
  canceledAt: true,
  cancelReason: true,
  createdAt: true,
  updatedAt: true,
  student: { select: { id: true, name: true, status: true } },
  service: { select: { id: true, name: true } },
  class: { select: { id: true, name: true } },
  lesson: { select: { id: true, title: true, startsAt: true } },
  payments: {
    select: paymentSelect,
    orderBy: [{ paidAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
  },
} satisfies Prisma.ChargeSelect;

export type PaymentRow = Prisma.PaymentGetPayload<{ select: typeof paymentSelect }>;
export type ChargeRow = Prisma.ChargeGetPayload<{ select: typeof chargeSelect }>;

export type ChargeListFilter = {
  studentId?: string;
  query?: string;
  dueFrom?: Date;
  dueTo?: Date;
  take?: number;
};

export function findCharges(organizationId: string, filter: ChargeListFilter) {
  return prisma.charge.findMany({
    where: {
      organizationId,
      ...(filter.studentId ? { studentId: filter.studentId } : {}),
      ...(filter.query
        ? { student: { name: { contains: filter.query, mode: "insensitive" } } }
        : {}),
      ...(filter.dueFrom || filter.dueTo
        ? {
            dueDate: {
              ...(filter.dueFrom ? { gte: filter.dueFrom } : {}),
              ...(filter.dueTo ? { lte: filter.dueTo } : {}),
            },
          }
        : {}),
    },
    orderBy: [{ dueDate: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    ...(filter.take ? { take: filter.take } : {}),
    select: chargeSelect,
  });
}

export function findChargeMatches(organizationId: string, studentIds: string[]) {
  if (studentIds.length === 0) return Promise.resolve([]);
  return prisma.charge.findMany({
    where: { organizationId, studentId: { in: studentIds }, canceledAt: null },
    select: {
      id: true,
      studentId: true,
      description: true,
      amountCents: true,
      dueDate: true,
      payments: {
        where: { status: "CONFIRMED" },
        select: { amountCents: true },
      },
    },
  });
}

export function findCharge(organizationId: string, id: string, db: Db = prisma) {
  return db.charge.findFirst({ where: { id, organizationId }, select: chargeSelect });
}

export function findPayment(organizationId: string, id: string, db: Db = prisma) {
  return db.payment.findFirst({ where: { id, organizationId }, select: paymentSelect });
}

export function findPaymentsByCharge(organizationId: string, chargeId: string, db: Db = prisma) {
  return db.payment.findMany({
    where: { organizationId, chargeId },
    orderBy: [{ paidAt: "asc" }, { createdAt: "asc" }, { id: "asc" }],
    select: paymentSelect,
  });
}

export function insertCharge(
  data: {
    organizationId: string;
    studentId: string;
    description: string;
    amountCents: number;
    dueDate: Date;
    notes: string | null;
    serviceId: string | null;
    classId: string | null;
    lessonId: string | null;
  },
  db: Db = prisma,
) {
  return db.charge.create({ data, select: chargeSelect });
}

export function insertPayment(
  data: {
    organizationId: string;
    chargeId: string;
    amountCents: number;
    paidAt: Date;
    method: PaymentMethod;
    notes: string | null;
  },
  db: Db = prisma,
) {
  return db.payment.create({ data, select: paymentSelect });
}

export function updateChargeRow(
  organizationId: string,
  id: string,
  data: Prisma.ChargeUncheckedUpdateManyInput,
  db: Db = prisma,
) {
  return db.charge.updateMany({ where: { id, organizationId }, data });
}

/** Voids a confirmed payment once; already voided rows are left unchanged. */
export function voidConfirmedPayment(
  organizationId: string,
  id: string,
  data: { voidedAt: Date; voidReason: string; voidedByMembershipId: string },
  db: Db = prisma,
) {
  return db.payment.updateMany({
    where: { id, organizationId, status: "CONFIRMED" },
    data: {
      status: "VOIDED",
      voidedAt: data.voidedAt,
      voidReason: data.voidReason,
      voidedByMembershipId: data.voidedByMembershipId,
    },
  });
}

function centsOf(value: unknown) {
  const cents = typeof value === "bigint" ? Number(value) : Number(value ?? 0);
  return Number.isFinite(cents) ? cents : 0;
}

export async function sumConfirmedPayments(organizationId: string, start: Date, end: Date) {
  const result = await prisma.payment.aggregate({
    where: {
      organizationId,
      status: "CONFIRMED",
      paidAt: { gte: start, lt: end },
    },
    _sum: { amountCents: true },
  });
  return result._sum.amountCents ?? 0;
}

export async function sumActiveChargeAmounts(organizationId: string) {
  const result = await prisma.charge.aggregate({
    where: { organizationId, canceledAt: null },
    _sum: { amountCents: true },
  });
  return result._sum.amountCents ?? 0;
}

export async function sumConfirmedPaymentsOnActiveCharges(organizationId: string) {
  const result = await prisma.payment.aggregate({
    where: {
      organizationId,
      status: "CONFIRMED",
      charge: { canceledAt: null },
    },
    _sum: { amountCents: true },
  });
  return result._sum.amountCents ?? 0;
}

export async function sumChargesCreatedInRange(organizationId: string, start: Date, end: Date) {
  const result = await prisma.charge.aggregate({
    where: {
      organizationId,
      canceledAt: null,
      createdAt: { gte: start, lt: end },
    },
    _sum: { amountCents: true },
  });
  return result._sum.amountCents ?? 0;
}

export async function sumConfirmedPaymentsForChargesCreatedInRange(
  organizationId: string,
  start: Date,
  end: Date,
) {
  const result = await prisma.payment.aggregate({
    where: {
      organizationId,
      status: "CONFIRMED",
      charge: {
        canceledAt: null,
        createdAt: { gte: start, lt: end },
      },
    },
    _sum: { amountCents: true },
  });
  return result._sum.amountCents ?? 0;
}

export async function countChargesCreatedInRange(organizationId: string, start: Date, end: Date) {
  return prisma.charge.count({
    where: {
      organizationId,
      canceledAt: null,
      createdAt: { gte: start, lt: end },
    },
  });
}

/** Remaining balance of active charges whose due date is before `today`. */
export async function sumOverdueRemaining(organizationId: string, today: Date) {
  const dueBefore = today.toISOString().slice(0, 10);
  const rows = await prisma.$queryRaw<{ remaining: unknown }[]>`
    SELECT COALESCE(SUM(GREATEST(c.amount_cents - COALESCE(paid.total, 0), 0)), 0) AS remaining
    FROM charges c
    LEFT JOIN (
      SELECT charge_id, SUM(amount_cents) AS total
      FROM payments
      WHERE organization_id = ${organizationId}::uuid
        AND status = 'CONFIRMED'
      GROUP BY charge_id
    ) paid ON paid.charge_id = c.id
    WHERE c.organization_id = ${organizationId}::uuid
      AND c.canceled_at IS NULL
      AND c.due_date < ${dueBefore}::date
  `;
  return centsOf(rows[0]?.remaining);
}

export async function sumMonthlyConfirmedPayments(
  organizationId: string,
  start: Date,
  end: Date,
  timeZone: string,
) {
  const rows = await prisma.$queryRaw<{ month: string; received: unknown }[]>`
    SELECT to_char((paid_at AT TIME ZONE ${timeZone}), 'YYYY-MM') AS month,
           COALESCE(SUM(amount_cents), 0) AS received
    FROM payments
    WHERE organization_id = ${organizationId}::uuid
      AND status = 'CONFIRMED'
      AND paid_at >= ${start}
      AND paid_at < ${end}
    GROUP BY 1
    ORDER BY 1
  `;
  return rows.map((row) => ({ month: row.month, receivedCents: centsOf(row.received) }));
}

/** Row lock that serializes payments, voids and cancellation of one charge. */
export async function lockCharge(tx: Prisma.TransactionClient, organizationId: string, id: string) {
  const rows = await tx.$queryRaw<{ id: string }[]>`
    SELECT id FROM charges
    WHERE id = ${id}::uuid AND organization_id = ${organizationId}::uuid
    FOR UPDATE
  `;
  return rows.length > 0;
}
