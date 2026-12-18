import { WalletIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { DetailList, DetailRow } from "@/components/shared/detail-list";
import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { ChargeStatusBadge } from "@/components/shared/status-badges";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireOrganizationContext } from "@/lib/auth/session";
import { formatDateTime } from "@/lib/dates";
import { toLocalDate } from "@/lib/local-time";
import { centsToInput, formatCents } from "@/lib/money";
import { classPath, lessonPath, studentPath } from "@/lib/routes";
import { PAYMENT_METHOD_LABELS, PAYMENT_STATUS_LABELS } from "@/modules/financial/financial.labels";
import { getCharge } from "@/modules/financial/financial.service";
import { formatPhone } from "@/modules/students/phone";
import { getStudent } from "@/modules/students/student.service";

import { orNotFound } from "../../_lib/not-found";
import { cancelChargeAction, recordPaymentAction, voidPaymentAction } from "../actions";
import { CancelChargeDialog, RecordPaymentDialog, VoidPaymentDialog } from "../charge-dialogs";

export const metadata: Metadata = { title: "Cobrança" };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });

function formatDateOnly(value: string) {
  return dateFormat.format(new Date(`${value}T00:00:00Z`));
}

export default async function ChargePage(props: PageProps<"/financeiro/[id]">) {
  const { context } = await requireOrganizationContext();
  const { id } = await props.params;
  const charge = await orNotFound(getCharge(context, id));
  const student = await orNotFound(getStudent(context, charge.studentId));
  const timeZone = context.organization.timezone;
  const today = toLocalDate(new Date(), timeZone);
  const canPay = charge.status !== "CANCELED" && charge.remainingCents > 0;
  const canCancel = charge.status !== "CANCELED" && charge.status !== "PAID";

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader eyebrow="Cobrança" title={charge.description} description={student.name} />
        <div className="flex flex-wrap gap-2">
          {canPay && (
            <RecordPaymentDialog
              action={recordPaymentAction.bind(null, charge.id)}
              remainingLabel={formatCents(charge.remainingCents)}
              defaultAmount={centsToInput(charge.remainingCents)}
              defaultPaidOn={today}
            />
          )}
          {canCancel && <CancelChargeDialog action={cancelChargeAction.bind(null, charge.id)} />}
          <Button variant="outline" asChild>
            <Link href={studentPath(student.id)}>Ver aluno</Link>
          </Button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Dados da cobrança</CardTitle>
          </CardHeader>
          <DetailList>
            <DetailRow label="Aluno">
              <Link href={studentPath(student.id)} className="font-bold hover:underline">
                {student.name}
              </Link>
            </DetailRow>
            <DetailRow label="Telefone">{formatPhone(student.phone)}</DetailRow>
            <DetailRow label="Descrição">{charge.description}</DetailRow>
            <DetailRow label="Valor original">{formatCents(charge.amountCents)}</DetailRow>
            <DetailRow label="Total pago">{formatCents(charge.paidCents)}</DetailRow>
            <DetailRow label="Saldo restante">{formatCents(charge.remainingCents)}</DetailRow>
            <DetailRow label="Vencimento">{formatDateOnly(charge.dueDate)}</DetailRow>
            <DetailRow label="Status">
              <ChargeStatusBadge status={charge.status} />
            </DetailRow>
            <DetailRow label="Criada em">{formatDateTime(charge.createdAt, timeZone)}</DetailRow>
            {charge.service && <DetailRow label="Serviço">{charge.service.name}</DetailRow>}
            {charge.class && (
              <DetailRow label="Turma">
                <Link href={classPath(charge.class.id)} className="font-bold hover:underline">
                  {charge.class.name}
                </Link>
              </DetailRow>
            )}
            {charge.lesson && (
              <DetailRow label="Aula">
                <Link href={lessonPath(charge.lesson.id)} className="font-bold hover:underline">
                  {charge.lesson.title ?? formatDateTime(charge.lesson.startsAt, timeZone)}
                </Link>
              </DetailRow>
            )}
            {charge.notes && <DetailRow label="Observações">{charge.notes}</DetailRow>}
            {charge.status === "CANCELED" && (
              <DetailRow label="Cancelamento">
                {charge.canceledAt ? formatDateTime(charge.canceledAt, timeZone) : "—"}
                {charge.cancelReason && ` · ${charge.cancelReason}`}
              </DetailRow>
            )}
          </DetailList>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Saldo</CardTitle>
            <CardDescription>Valores derivados dos pagamentos confirmados.</CardDescription>
          </CardHeader>
          <p className="text-metric">{formatCents(charge.remainingCents)}</p>
          <dl className="grid grid-cols-2 gap-2 text-center">
            {[
              ["Pago", formatCents(charge.paidCents)],
              ["Total", formatCents(charge.amountCents)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-lg bg-muted px-2 py-2.5">
                <dt className="truncate text-[0.6875rem] font-bold text-muted-foreground">
                  {label}
                </dt>
                <dd className="mt-0.5 text-subtitle tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
        </Card>

        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Histórico de pagamentos</CardTitle>
            <CardDescription>
              Pagamentos estornados permanecem no histórico e não entram no saldo.
            </CardDescription>
          </CardHeader>
          {charge.payments.length === 0 ? (
            <EmptyState
              icon={WalletIcon}
              title="Nenhum pagamento registrado"
              description="Registre um pagamento integral ou parcial desta cobrança."
            />
          ) : (
            <ul className="divide-y divide-border">
              {charge.payments.map((payment) => (
                <li
                  key={payment.id}
                  className="flex flex-wrap items-start gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-bold tabular-nums">{formatCents(payment.amountCents)}</p>
                    <p className="text-caption text-muted-foreground">
                      {formatDateOnly(payment.paidOn)} · {PAYMENT_METHOD_LABELS[payment.method]}
                      {payment.notes && ` · ${payment.notes}`}
                    </p>
                    {payment.status === "VOIDED" && (
                      <p className="mt-1 text-caption text-muted-foreground">
                        Estornado
                        {payment.voidedAt && ` em ${formatDateTime(payment.voidedAt, timeZone)}`}
                        {payment.voidReason && ` · ${payment.voidReason}`}
                        {payment.voidedByName && ` · ${payment.voidedByName}`}
                      </p>
                    )}
                  </div>
                  <Badge variant={payment.status === "VOIDED" ? "neutral" : "success"}>
                    {PAYMENT_STATUS_LABELS[payment.status]}
                  </Badge>
                  {payment.status === "CONFIRMED" && charge.status !== "CANCELED" && (
                    <VoidPaymentDialog
                      action={voidPaymentAction.bind(null, payment.id)}
                      amountLabel={formatCents(payment.amountCents)}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  );
}
