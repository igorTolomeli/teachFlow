import { ChevronRightIcon, PlusIcon, SearchIcon, WalletIcon } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { ChargeStatusBadge } from "@/components/shared/status-badges";
import { Button } from "@/components/ui/button";
import { Card, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { requireOrganizationContext } from "@/lib/auth/session";
import { ValidationError } from "@/lib/errors";
import { addDays, isLocalDate, toLocalDate } from "@/lib/local-time";
import { formatCents } from "@/lib/money";
import { chargePath, routes } from "@/lib/routes";
import { isUuid } from "@/lib/validation";
import { CHARGE_STATUS_LABELS, OVERVIEW_PERIOD_LABELS } from "@/modules/financial/financial.labels";
import { CHARGE_STATUSES } from "@/modules/financial/financial-state";
import {
  getChargeComposition,
  getFinancialOverview,
  getMonthlyReceipts,
  listChargesByPeriod,
  type Charge,
  type ChargeComposition,
  type FinancialOverview,
  type MonthlyReceipt,
} from "@/modules/financial/financial.service";
import { OVERVIEW_PERIODS, type OverviewPeriod } from "@/modules/financial/financial.schemas";

import { CompositionChart } from "./composition-chart";
import { OverviewPeriodForm } from "./overview-period-form";
import { ReceiptsChart } from "./receipts-chart";

export const metadata: Metadata = { title: "Financeiro" };

const dateFormat = new Intl.DateTimeFormat("pt-BR", { timeZone: "UTC" });

function formatDateOnly(value: string) {
  return dateFormat.format(new Date(`${value}T00:00:00Z`));
}

function single(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

function isOverviewPeriod(value: string): value is OverviewPeriod {
  return (OVERVIEW_PERIODS as readonly string[]).includes(value);
}

export default async function FinancePage(props: PageProps<"/financeiro">) {
  const { context } = await requireOrganizationContext();
  const params = await props.searchParams;
  const today = toLocalDate(new Date(), context.organization.timezone);
  const defaultFrom = addDays(today, -180);
  const defaultTo = addDays(today, 180);
  const query = single(params.busca) ?? "";
  const status = single(params.status) ?? "";
  const fromParam = single(params.de) ?? "";
  const toParam = single(params.ate) ?? "";
  const dueDate = single(params.vencimento) ?? "";
  const studentParam = single(params.aluno) ?? "";
  const from = isLocalDate(fromParam) ? fromParam : defaultFrom;
  const to = isLocalDate(toParam) ? toParam : defaultTo;
  const studentId = isUuid(studentParam) ? studentParam : "";
  const filtered =
    query !== "" ||
    status !== "" ||
    dueDate !== "" ||
    fromParam !== "" ||
    toParam !== "" ||
    studentId !== "";

  const presetParam = single(params.periodo) ?? "mes";
  const preset = isOverviewPeriod(presetParam) ? presetParam : "mes";
  const customFrom = single(params.inicio) ?? "";
  const customTo = single(params.fim) ?? "";

  let overview: FinancialOverview | null = null;
  let monthly: MonthlyReceipt[] = [];
  let composition: ChargeComposition | null = null;
  let overviewError: string | undefined;
  try {
    overview = await getFinancialOverview(context, {
      preset,
      from: customFrom,
      to: customTo,
    });
    [monthly, composition] = await Promise.all([
      getMonthlyReceipts(context),
      getChargeComposition(context, { from: overview.from, to: overview.to }),
    ]);
  } catch (error) {
    if (error instanceof ValidationError) {
      overviewError =
        error.fieldErrors.to?.[0] ??
        error.fieldErrors.from?.[0] ??
        error.fieldErrors.preset?.[0] ??
        error.message;
    } else {
      throw error;
    }
  }

  let charges: Charge[] = [];
  let limited = false;
  let filterError: string | undefined;
  try {
    const result = await listChargesByPeriod(context, {
      from,
      to,
      query,
      status,
      dueDate,
      studentId,
    });
    charges = result.charges;
    limited = result.limited;
  } catch (error) {
    if (error instanceof ValidationError) {
      filterError =
        error.fieldErrors.to?.[0] ??
        error.fieldErrors.from?.[0] ??
        error.fieldErrors.dueDate?.[0] ??
        error.message;
    } else {
      throw error;
    }
  }

  const periodLabel = overview
    ? `${formatDateOnly(overview.from)} a ${formatDateOnly(overview.to)}`
    : OVERVIEW_PERIOD_LABELS[preset];

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader title="Financeiro" description="Cobranças, pagamentos e saldos dos alunos." />
        <Button asChild>
          <Link href={routes.newCharge}>
            <PlusIcon />
            Nova cobrança
          </Link>
        </Button>
      </div>

      <div className="mb-4 flex flex-col gap-4">
        <OverviewPeriodForm
          preset={overview?.preset ?? preset}
          from={overview?.from ?? (isLocalDate(customFrom) ? customFrom : today)}
          to={overview?.to ?? (isLocalDate(customTo) ? customTo : today)}
          hiddenFields={{
            busca: query,
            status,
            de: fromParam,
            ate: toParam,
            vencimento: dueDate,
            aluno: studentId,
          }}
        />
        {overviewError && (
          <p className="text-caption text-danger" role="alert">
            {overviewError}
          </p>
        )}
        {overview && (
          <>
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
              {[
                {
                  label: "Recebido no período",
                  value: overview.receivedCents,
                  hint: `Pagamentos confirmados de ${periodLabel}. Estornos não entram.`,
                },
                {
                  label: "Em aberto",
                  value: overview.openCents,
                  hint: "Saldo atual de todas as cobranças ativas, sem limite de período.",
                },
                {
                  label: "Vencido",
                  value: overview.overdueCents,
                  hint: "Parte do saldo em aberto cujo vencimento já passou.",
                },
                {
                  label: "Cobrado no período",
                  value: overview.chargedCents,
                  hint: `Valor original das cobranças criadas de ${periodLabel}, sem canceladas.`,
                },
              ].map((indicator) => (
                <Card key={indicator.label} className="gap-2">
                  <p className="text-caption font-bold text-muted-foreground">{indicator.label}</p>
                  <p className="text-metric tabular-nums">{formatCents(indicator.value)}</p>
                  <p className="text-caption text-muted-foreground">{indicator.hint}</p>
                </Card>
              ))}
            </div>
            <div className="grid gap-4">
              <Card>
                <CardHeader>
                  <CardTitle>Evolução dos recebimentos</CardTitle>
                  <CardDescription>
                    Pagamentos confirmados dos últimos 12 meses, pelo mês em que foram realizados.
                  </CardDescription>
                </CardHeader>
                <ReceiptsChart data={monthly} />
              </Card>
              <Card>
                <CardHeader>
                  <CardTitle>Recebido x falta receber</CardTitle>
                  <CardDescription>
                    Cobranças criadas de {periodLabel} e seus saldos atuais. Canceladas e estornos
                    ficam de fora.
                  </CardDescription>
                </CardHeader>
                {composition && composition.chargeCount > 0 ? (
                  <CompositionChart
                    receivedCents={composition.receivedCents}
                    remainingCents={composition.remainingCents}
                  />
                ) : (
                  <EmptyState
                    icon={WalletIcon}
                    title="Sem cobranças neste período"
                    description="Quando houver cobranças criadas no intervalo, a composição aparece aqui."
                  />
                )}
              </Card>
            </div>
          </>
        )}
      </div>

      <Form action="" className="mb-4 flex flex-col gap-2" role="search">
        {studentId && <input type="hidden" name="aluno" value={studentId} />}
        {preset !== "mes" && <input type="hidden" name="periodo" value={preset} />}
        {preset === "custom" && customFrom && (
          <input type="hidden" name="inicio" value={customFrom} />
        )}
        {preset === "custom" && customTo && <input type="hidden" name="fim" value={customTo} />}
        <div className="flex flex-col gap-2 sm:flex-row">
          <label htmlFor="busca" className="sr-only">
            Buscar por nome do aluno
          </label>
          <div className="relative flex-1">
            <SearchIcon
              className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="busca"
              name="busca"
              type="search"
              defaultValue={query}
              placeholder="Buscar por nome do aluno"
              className="pl-10"
            />
          </div>
          <label htmlFor="status" className="sr-only">
            Status
          </label>
          <NativeSelect id="status" name="status" defaultValue={status} className="sm:w-48">
            <NativeSelectOption value="">Todos os status</NativeSelectOption>
            {CHARGE_STATUSES.map((value) => (
              <NativeSelectOption key={value} value={value}>
                {CHARGE_STATUS_LABELS[value]}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <div>
            <label htmlFor="de" className="mb-1 block text-caption text-muted-foreground">
              Período de
            </label>
            <Input id="de" name="de" type="date" defaultValue={from} />
          </div>
          <div>
            <label htmlFor="ate" className="mb-1 block text-caption text-muted-foreground">
              Período até
            </label>
            <Input id="ate" name="ate" type="date" defaultValue={to} />
          </div>
          <div>
            <label htmlFor="vencimento" className="mb-1 block text-caption text-muted-foreground">
              Vencimento
            </label>
            <Input
              id="vencimento"
              name="vencimento"
              type="date"
              defaultValue={isLocalDate(dueDate) ? dueDate : ""}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="secondary">
            Filtrar
          </Button>
          {filtered && (
            <Button variant="outline" asChild>
              <Link href={routes.finance}>Limpar filtros</Link>
            </Button>
          )}
        </div>
      </Form>

      {filterError && (
        <p className="mb-4 text-caption text-danger" role="alert">
          {filterError}
        </p>
      )}

      {charges.length === 0 ? (
        <EmptyState
          icon={WalletIcon}
          title={
            filtered || filterError
              ? "Nenhuma cobrança encontrada"
              : "Nenhuma cobrança neste período"
          }
          description={
            filtered || filterError
              ? "Revise a busca, o status, o período ou o vencimento."
              : "Crie uma cobrança para acompanhar pagamentos e saldos."
          }
          action={
            filtered || filterError ? (
              <Button variant="outline" asChild>
                <Link href={routes.finance}>Limpar filtros</Link>
              </Button>
            ) : (
              <Button asChild>
                <Link href={routes.newCharge}>
                  <PlusIcon />
                  Nova cobrança
                </Link>
              </Button>
            )
          }
        />
      ) : (
        <Card className="gap-0 p-2 sm:p-3">
          <ul className="divide-y divide-border">
            {charges.map((charge) => (
              <li key={charge.id}>
                <Link
                  href={chargePath(charge.id)}
                  className="group flex items-start gap-3 rounded-lg px-2 py-3 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-bold">{charge.student.name}</p>
                      <ChargeStatusBadge status={charge.status} />
                    </div>
                    <p className="truncate text-caption text-muted-foreground">
                      {charge.description}
                    </p>
                    <p className="mt-1 text-caption tabular-nums">
                      Total {formatCents(charge.amountCents)} · Pago {formatCents(charge.paidCents)}{" "}
                      · Saldo {formatCents(charge.remainingCents)}
                    </p>
                    <p className="text-caption text-muted-foreground tabular-nums">
                      Vence {formatDateOnly(charge.dueDate)} · Criada{" "}
                      {formatDateOnly(toLocalDate(charge.createdAt, context.organization.timezone))}
                    </p>
                  </div>
                  <ChevronRightIcon
                    className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}
      {limited && (
        <p className="mt-3 text-caption text-muted-foreground">
          Mostrando as primeiras {charges.length} cobranças. Use os filtros para encontrar outras.
        </p>
      )}
    </>
  );
}
