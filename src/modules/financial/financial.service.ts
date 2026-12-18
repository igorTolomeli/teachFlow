import "server-only";

import type { Prisma } from "@/generated/prisma/client";
import { prisma, type Db } from "@/lib/database/prisma";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import {
  addMonths,
  daysBetween,
  fromDateOnly,
  localDaysRange,
  startOfMonth,
  toDateOnly,
  toLocalDate,
  zonedTimeToUtc,
  type LocalDate,
} from "@/lib/local-time";
import { formatCents } from "@/lib/money";
import { isUuid, parseInput } from "@/lib/validation";
import { getService } from "@/modules/catalog/catalog.service";
import { getClass } from "@/modules/classes/class.service";
import { getLesson } from "@/modules/lessons/lesson.service";
import {
  requireMembership,
  type OrganizationContext,
} from "@/modules/organizations/organization.service";
import { getStudent } from "@/modules/students/student.service";

import {
  countChargesCreatedInRange,
  findCharge,
  findChargeMatches,
  findCharges,
  findPayment,
  findPaymentsByCharge,
  insertCharge,
  insertPayment,
  lockCharge,
  sumActiveChargeAmounts,
  sumChargesCreatedInRange,
  sumConfirmedPayments,
  sumConfirmedPaymentsForChargesCreatedInRange,
  sumConfirmedPaymentsOnActiveCharges,
  sumMonthlyConfirmedPayments,
  sumOverdueRemaining,
  updateChargeRow,
  voidConfirmedPayment,
  type ChargeRow,
  type PaymentRow,
} from "./financial.repository";
import {
  cancelChargeSchema,
  chargeInputSchema,
  chargePeriodSchema,
  dateRangeSchema,
  MAX_CHARGE_RANGE_DAYS,
  overviewPeriodSchema,
  paymentInputSchema,
  voidPaymentSchema,
  type OverviewPeriod,
} from "./financial.schemas";
import {
  paidCentsOf,
  resolveChargeState,
  type ChargeState,
  type ChargeStatus,
} from "./financial-state";

export type Payment = Omit<PaymentRow, "voidedBy"> & {
  paidOn: string;
  voidedByName: string | null;
};

export type Charge = Omit<ChargeRow, "dueDate" | "payments"> &
  ChargeState & {
    dueDate: string;
    payments: Payment[];
  };

const LIST_LIMIT = 200;

const TRANSACTION_OPTIONS = { maxWait: 5_000, timeout: 10_000 } as const;

function orgId(context: OrganizationContext) {
  return context.organization.id;
}

function todayOf(context: OrganizationContext) {
  return toLocalDate(new Date(), context.organization.timezone);
}

function toPayment(row: PaymentRow, timeZone: string): Payment {
  const { voidedBy, ...payment } = row;
  return {
    ...payment,
    paidOn: toLocalDate(row.paidAt, timeZone),
    voidedByName: voidedBy?.user.name ?? null,
  };
}

function toCharge(row: ChargeRow, context: OrganizationContext): Charge {
  const dueDate = fromDateOnly(row.dueDate);
  const state = resolveChargeState({
    amountCents: row.amountCents,
    paidCents: paidCentsOf(row.payments),
    dueDate,
    today: todayOf(context),
    canceled: row.canceledAt !== null,
  });
  return {
    ...row,
    dueDate,
    payments: row.payments.map((payment) => toPayment(payment, context.organization.timezone)),
    ...state,
  };
}

async function requireChargeRow(context: OrganizationContext, id: string, db: Db = prisma) {
  const row = isUuid(id) ? await findCharge(orgId(context), id, db) : null;
  if (!row) throw new NotFoundError("Cobrança não encontrada.");
  return row;
}

async function requireReferences(
  context: OrganizationContext,
  input: {
    studentId: string;
    serviceId: string | null;
    classId: string | null;
    lessonId: string | null;
  },
  db: Db = prisma,
) {
  await getStudent(context, input.studentId, db);
  if (input.serviceId) await getService(context, input.serviceId, db);
  if (input.classId) await getClass(context, input.classId, db);
  if (input.lessonId) await getLesson(context, input.lessonId);
}

function paidAtOf(paidOn: string, context: OrganizationContext) {
  const today = todayOf(context);
  if (paidOn > today) {
    throw new ValidationError("A data do pagamento não pode ser futura.", {
      paidOn: ["A data do pagamento não pode ser futura."],
    });
  }
  if (paidOn === today) return new Date();
  return zonedTimeToUtc(paidOn, 0, context.organization.timezone);
}

export async function createCharge(
  context: OrganizationContext,
  input: unknown,
  db: Db = prisma,
): Promise<Charge> {
  const data = parseInput(chargeInputSchema, input, "Revise os dados da cobrança.");
  await requireReferences(context, data, db);
  const row = await insertCharge(
    {
      organizationId: orgId(context),
      studentId: data.studentId,
      description: data.description,
      amountCents: data.amount,
      dueDate: toDateOnly(data.dueDate),
      notes: data.notes,
      serviceId: data.serviceId,
      classId: data.classId,
      lessonId: data.lessonId,
    },
    db,
  );
  return toCharge(row, context);
}

export async function listChargeMatches(context: OrganizationContext, studentIds: string[]) {
  const rows = await findChargeMatches(orgId(context), studentIds.slice(0, 2000));
  return rows.map((row) => ({
    id: row.id,
    studentId: row.studentId,
    description: row.description,
    amountCents: row.amountCents,
    dueDate: fromDateOnly(row.dueDate),
    remainingCents: Math.max(
      0,
      row.amountCents - row.payments.reduce((sum, payment) => sum + payment.amountCents, 0),
    ),
  }));
}

export async function getCharge(
  context: OrganizationContext,
  id: string,
  db: Db = prisma,
): Promise<Charge> {
  return toCharge(await requireChargeRow(context, id, db), context);
}

export async function listChargesByStudent(
  context: OrganizationContext,
  studentId: string,
): Promise<{ charges: Charge[]; limited: boolean }> {
  await getStudent(context, studentId);
  const rows = await findCharges(orgId(context), { studentId, take: LIST_LIMIT });
  return {
    charges: rows.map((row) => toCharge(row, context)),
    limited: rows.length === LIST_LIMIT,
  };
}

export type StudentPayment = Payment & { chargeDescription: string };

export type StudentFinancialSummary = {
  chargeCount: number;
  paidCents: number;
  remainingCents: number;
  openCharges: Charge[];
  overdueCharges: Charge[];
  payments: StudentPayment[];
  limited: boolean;
};

/** Totals and lists derived from the same charge state used everywhere else. */
export async function getStudentFinancialSummary(
  context: OrganizationContext,
  studentId: string,
): Promise<StudentFinancialSummary> {
  const { charges, limited } = await listChargesByStudent(context, studentId);
  const active = charges.filter((charge) => charge.status !== "CANCELED");
  return {
    chargeCount: charges.length,
    paidCents: active.reduce((sum, charge) => sum + charge.paidCents, 0),
    remainingCents: active.reduce((sum, charge) => sum + charge.remainingCents, 0),
    openCharges: charges.filter(
      (charge) => charge.status !== "PAID" && charge.status !== "CANCELED",
    ),
    overdueCharges: charges.filter((charge) => charge.status === "OVERDUE"),
    payments: charges
      .flatMap((charge) =>
        charge.payments.map((payment) => ({
          ...payment,
          chargeDescription: charge.description,
        })),
      )
      .sort((left, right) => right.paidAt.getTime() - left.paidAt.getTime()),
    limited,
  };
}

export type OverviewRange = {
  preset: OverviewPeriod;
  from: LocalDate;
  to: LocalDate;
};

export type FinancialOverview = OverviewRange & {
  receivedCents: number;
  openCents: number;
  overdueCents: number;
  chargedCents: number;
};

export type MonthlyReceipt = {
  month: string;
  receivedCents: number;
};

export type ChargeComposition = {
  from: LocalDate;
  to: LocalDate;
  receivedCents: number;
  remainingCents: number;
  totalCents: number;
  chargeCount: number;
};

export function resolveOverviewRange(today: LocalDate, input: unknown): OverviewRange {
  const filter = parseInput(overviewPeriodSchema, input, "Período inválido.");
  if (filter.preset === "custom") {
    if (!filter.from || !filter.to) {
      throw new ValidationError("Período inválido.", {
        from: filter.from ? undefined : ["Informe a data inicial."],
        to: filter.to ? undefined : ["Informe a data final."],
      });
    }
    const from = filter.from;
    const to = filter.to;
    if (daysBetween(from, to) > MAX_CHARGE_RANGE_DAYS) {
      throw new ValidationError("Período muito longo.", {
        to: [`Consulte no máximo ${MAX_CHARGE_RANGE_DAYS} dias por vez.`],
      });
    }
    return { preset: "custom", from, to };
  }
  if (filter.preset === "mes") return { preset: "mes", from: startOfMonth(today), to: today };
  const monthsBack = filter.preset === "3m" ? -2 : filter.preset === "6m" ? -5 : -11;
  return { preset: filter.preset, from: addMonths(today, monthsBack), to: today };
}

function rangeOf(context: OrganizationContext, from: LocalDate, to: LocalDate) {
  return localDaysRange(from, to, context.organization.timezone);
}

async function currentBalances(context: OrganizationContext) {
  const organizationId = orgId(context);
  const today = todayOf(context);
  const [charged, paid, overdueCents] = await Promise.all([
    sumActiveChargeAmounts(organizationId),
    sumConfirmedPaymentsOnActiveCharges(organizationId),
    sumOverdueRemaining(organizationId, toDateOnly(today)),
  ]);
  return {
    openCents: Math.max(0, charged - paid),
    overdueCents,
  };
}

export async function getFinancialOverview(
  context: OrganizationContext,
  input: unknown = {},
): Promise<FinancialOverview> {
  const range = resolveOverviewRange(todayOf(context), input);
  const { start, end } = rangeOf(context, range.from, range.to);
  const [receivedCents, chargedCents, balances] = await Promise.all([
    sumConfirmedPayments(orgId(context), start, end),
    sumChargesCreatedInRange(orgId(context), start, end),
    currentBalances(context),
  ]);
  return { ...range, receivedCents, chargedCents, ...balances };
}

export async function getMonthlyReceipts(context: OrganizationContext): Promise<MonthlyReceipt[]> {
  const today = todayOf(context);
  const from = addMonths(today, -11);
  const { start, end } = rangeOf(context, from, today);
  const rows = await sumMonthlyConfirmedPayments(
    orgId(context),
    start,
    end,
    context.organization.timezone,
  );
  const byMonth = new Map(rows.map((row) => [row.month, row.receivedCents]));
  return Array.from({ length: 12 }, (_, index) => {
    const month = addMonths(today, index - 11).slice(0, 7);
    return { month, receivedCents: byMonth.get(month) ?? 0 };
  });
}

export async function getChargeComposition(
  context: OrganizationContext,
  input: unknown,
): Promise<ChargeComposition> {
  const range = parseInput(dateRangeSchema, input, "Período inválido.");
  if (daysBetween(range.from, range.to) > MAX_CHARGE_RANGE_DAYS) {
    throw new ValidationError("Período muito longo.", {
      to: [`Consulte no máximo ${MAX_CHARGE_RANGE_DAYS} dias por vez.`],
    });
  }
  const { start, end } = rangeOf(context, range.from, range.to);
  const organizationId = orgId(context);
  const [totalCents, receivedCents, chargeCount] = await Promise.all([
    sumChargesCreatedInRange(organizationId, start, end),
    sumConfirmedPaymentsForChargesCreatedInRange(organizationId, start, end),
    countChargesCreatedInRange(organizationId, start, end),
  ]);
  return {
    from: range.from,
    to: range.to,
    receivedCents,
    remainingCents: Math.max(0, totalCents - receivedCents),
    totalCents,
    chargeCount,
  };
}

export async function listChargesByPeriod(
  context: OrganizationContext,
  input: unknown,
): Promise<{ charges: Charge[]; limited: boolean }> {
  const filter = parseInput(chargePeriodSchema, input, "Período ou filtros inválidos.");
  if (daysBetween(filter.from, filter.to) > MAX_CHARGE_RANGE_DAYS) {
    throw new ValidationError("Período muito longo.", {
      to: [`Consulte no máximo ${MAX_CHARGE_RANGE_DAYS} dias por vez.`],
    });
  }
  if (filter.studentId) await getStudent(context, filter.studentId);
  const dueFrom = filter.dueDate ?? filter.from;
  const dueTo = filter.dueDate ?? filter.to;
  const rows = await findCharges(orgId(context), {
    studentId: filter.studentId ?? undefined,
    query: filter.query,
    dueFrom: toDateOnly(dueFrom),
    dueTo: toDateOnly(dueTo),
    // Status is derived, so it cannot be filtered in SQL before the limit.
    ...(filter.status ? {} : { take: LIST_LIMIT }),
  });
  const matched = rows
    .map((row) => toCharge(row, context))
    .filter((charge) => (filter.status ? charge.status === filter.status : true));
  return {
    charges: matched.slice(0, LIST_LIMIT),
    limited: filter.status ? matched.length > LIST_LIMIT : rows.length === LIST_LIMIT,
  };
}

export async function listPayments(
  context: OrganizationContext,
  chargeId: string,
): Promise<Payment[]> {
  await requireChargeRow(context, chargeId);
  const rows = await findPaymentsByCharge(orgId(context), chargeId);
  return rows.map((row) => toPayment(row, context.organization.timezone));
}

export async function getPayment(context: OrganizationContext, id: string): Promise<Payment> {
  const row = isUuid(id) ? await findPayment(orgId(context), id) : null;
  if (!row) throw new NotFoundError("Pagamento não encontrado.");
  return toPayment(row, context.organization.timezone);
}

export async function calculatePendingBalance(
  context: OrganizationContext,
  chargeId: string,
): Promise<number> {
  return (await getCharge(context, chargeId)).remainingCents;
}

export async function determineChargeStatus(
  context: OrganizationContext,
  chargeId: string,
): Promise<ChargeStatus> {
  return (await getCharge(context, chargeId)).status;
}

export async function recordPayment(
  context: OrganizationContext,
  chargeId: string,
  input: unknown,
  tx?: Prisma.TransactionClient,
): Promise<Charge & { paymentId: string }> {
  const data = parseInput(paymentInputSchema, input, "Revise os dados do pagamento.");
  const paidAt = paidAtOf(data.paidOn, context);
  let paymentId = "";

  const run = async (db: Prisma.TransactionClient) => {
    if (!(await lockCharge(db, orgId(context), chargeId))) {
      throw new NotFoundError("Cobrança não encontrada.");
    }
    const charge = await requireChargeRow(context, chargeId, db);
    const current = toCharge(charge, context);
    if (current.status === "CANCELED") {
      throw new ConflictError(
        "CHARGE_CANCELED",
        "Não é possível registrar pagamento em cobrança cancelada.",
      );
    }
    if (data.amount > current.remainingCents) {
      throw new ConflictError(
        "PAYMENT_EXCEEDS_BALANCE",
        current.remainingCents === 0
          ? "Esta cobrança já está paga."
          : `O pagamento ultrapassa o saldo restante de ${formatCents(current.remainingCents)}.`,
      );
    }
    const payment = await insertPayment(
      {
        organizationId: orgId(context),
        chargeId: charge.id,
        amountCents: data.amount,
        paidAt,
        method: data.method,
        notes: data.notes,
      },
      db,
    );
    paymentId = payment.id;
  };
  if (tx) await run(tx);
  else await prisma.$transaction(run, TRANSACTION_OPTIONS);

  const charge = await getCharge(context, chargeId, tx);
  return { ...charge, paymentId };
}

export async function voidPayment(
  context: OrganizationContext,
  paymentId: string,
  input: unknown,
): Promise<Charge> {
  const data = parseInput(voidPaymentSchema, input, "Informe o motivo do estorno.");
  const payment = isUuid(paymentId) ? await findPayment(orgId(context), paymentId) : null;
  if (!payment) throw new NotFoundError("Pagamento não encontrado.");

  await prisma.$transaction(async (tx) => {
    if (!(await lockCharge(tx, orgId(context), payment.chargeId))) {
      throw new NotFoundError("Cobrança não encontrada.");
    }
    const current = await findPayment(orgId(context), paymentId, tx);
    if (!current) throw new NotFoundError("Pagamento não encontrado.");
    if (current.status === "VOIDED") {
      throw new ConflictError("PAYMENT_ALREADY_VOIDED", "Este pagamento já foi estornado.");
    }
    const charge = await requireChargeRow(context, current.chargeId, tx);
    if (charge.canceledAt) {
      throw new ConflictError(
        "CHARGE_CANCELED",
        "Não é possível estornar pagamento de cobrança cancelada.",
      );
    }
    const actor = await requireMembership(context, tx);
    const voided = await voidConfirmedPayment(
      orgId(context),
      current.id,
      {
        voidedAt: new Date(),
        voidReason: data.reason,
        voidedByMembershipId: actor.membershipId,
      },
      tx,
    );
    if (voided.count === 0) {
      throw new ConflictError("PAYMENT_ALREADY_VOIDED", "Este pagamento já foi estornado.");
    }
  }, TRANSACTION_OPTIONS);

  return getCharge(context, payment.chargeId);
}

export async function cancelCharge(
  context: OrganizationContext,
  chargeId: string,
  input: unknown = {},
): Promise<Charge> {
  const data = parseInput(cancelChargeSchema, input, "Revise o cancelamento da cobrança.");

  await prisma.$transaction(async (tx) => {
    if (!(await lockCharge(tx, orgId(context), chargeId))) {
      throw new NotFoundError("Cobrança não encontrada.");
    }
    const current = toCharge(await requireChargeRow(context, chargeId, tx), context);
    if (current.status === "CANCELED") {
      throw new ConflictError("CHARGE_ALREADY_CANCELED", "Esta cobrança já está cancelada.");
    }
    if (current.status === "PAID") {
      throw new ConflictError(
        "CHARGE_ALREADY_PAID",
        "Cobranças pagas não podem ser canceladas. Estorne os pagamentos primeiro.",
      );
    }
    await updateChargeRow(
      orgId(context),
      chargeId,
      { canceledAt: new Date(), cancelReason: data.reason },
      tx,
    );
  }, TRANSACTION_OPTIONS);

  return getCharge(context, chargeId);
}
