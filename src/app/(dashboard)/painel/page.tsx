import { cn } from "cn";
import { CalendarClockIcon, CheckIcon, WalletIcon } from "lucide-react";
import type { Metadata } from "next";

import { PageHeader } from "@/components/shared/page-header";
import { Badge } from "@/components/ui/badge";
import { requireOrganizationContext } from "@/lib/auth/session";
import { formatLongDate, greetingFor } from "@/lib/dates";
import { timeZoneLabel } from "@/modules/organizations/organization.labels";

export const metadata: Metadata = { title: "Início" };

const LESSON_INDICATORS = ["Confirmados", "Vagas livres", "Lista de espera"];

export default async function DashboardPage() {
  const { session, context } = await requireOrganizationContext();
  const { organization } = context;
  const now = new Date();
  const firstName = session.user.name.split(" ")[0];

  const steps = [
    { label: "Conta criada", detail: session.user.email, done: true },
    {
      label: "Organização configurada",
      detail: `${organization.name} · ${timeZoneLabel(organization.timezone)}`,
      done: true,
    },
    {
      label: "Cadastrar turmas e horários",
      detail: "Capacidade, local e dias da semana",
      done: false,
    },
    { label: "Cadastrar alunos", detail: "Nome, telefone e turmas de cada aluno", done: false },
    {
      label: "Conectar o WhatsApp",
      detail: "Enquetes de presença nos grupos das turmas",
      done: false,
    },
  ];
  const completed = steps.filter((step) => step.done).length;

  return (
    <>
      <PageHeader
        eyebrow={formatLongDate(now, organization.timezone)}
        title={`${greetingFor(now, organization.timezone)}, ${firstName}`}
        description={`Resumo da operação de ${organization.name}.`}
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <section
          aria-labelledby="next-lesson-title"
          className="relative overflow-hidden rounded-xl bg-brand-navy p-5 text-white sm:p-6 lg:col-span-2"
        >
          <p id="next-lesson-title" className="text-overline text-brand-lime">
            Próxima aula
          </p>
          <div className="mt-5 flex items-start gap-4">
            <span className="flex size-12 shrink-0 items-center justify-center rounded-lg bg-white/8 text-brand-lime">
              <CalendarClockIcon className="size-6" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2 className="text-subtitle">Nenhuma aula agendada</h2>
              <p className="mt-1 text-caption text-sidebar-foreground">
                Assim que suas turmas e horários forem cadastrados, a próxima aula aparece aqui com
                as confirmações em tempo real.
              </p>
            </div>
          </div>
          <dl className="mt-6 grid grid-cols-3 gap-2">
            {LESSON_INDICATORS.map((label) => (
              <div key={label} className="min-w-0 rounded-lg bg-white/6 px-3 py-3">
                <dt className="truncate text-[0.6875rem] font-bold text-sidebar-foreground">
                  {label}
                </dt>
                <dd className="mt-1 text-[1.5rem] leading-none font-extrabold text-white/35 tabular-nums">
                  —
                </dd>
              </div>
            ))}
          </dl>
        </section>

        <section
          aria-labelledby="payments-title"
          className="flex flex-col rounded-xl border border-border bg-card p-5 sm:p-6"
        >
          <div className="flex items-center justify-between gap-3">
            <p id="payments-title" className="text-overline text-muted-foreground">
              Mensalidades
            </p>
            <WalletIcon className="size-5 text-muted-foreground" aria-hidden="true" />
          </div>
          <p className="mt-4 text-metric text-foreground/25">—</p>
          <p className="mt-3 text-caption text-muted-foreground">
            Pendentes, pagas e atrasadas do mês aparecem aqui quando o financeiro for ativado.
          </p>
          <Badge variant="outline" className="mt-auto self-start max-lg:mt-4">
            Em breve
          </Badge>
        </section>
      </div>

      <section
        aria-labelledby="setup-title"
        className="mt-4 rounded-xl border border-border bg-card p-5 sm:p-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="setup-title" className="text-subtitle">
              Primeiros passos
            </h2>
            <p className="text-caption text-muted-foreground">
              {completed} de {steps.length} concluídos
            </p>
          </div>
          <div
            className="h-2 w-full overflow-hidden rounded-full bg-muted sm:w-48"
            role="progressbar"
            aria-label="Progresso da configuração"
            aria-valuemin={0}
            aria-valuemax={steps.length}
            aria-valuenow={completed}
          >
            <div
              className="h-full rounded-full bg-primary"
              style={{ width: `${(completed / steps.length) * 100}%` }}
            />
          </div>
        </div>

        <ol className="mt-5 divide-y divide-border">
          {steps.map((step, index) => (
            <li key={step.label} className="flex items-center gap-3.5 py-3.5 first:pt-0 last:pb-0">
              <span
                className={cn(
                  "flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold",
                  step.done
                    ? "bg-primary text-primary-foreground"
                    : "border border-border text-muted-foreground",
                )}
                aria-hidden="true"
              >
                {step.done ? <CheckIcon className="size-4" strokeWidth={3} /> : index + 1}
              </span>
              <div className="min-w-0 flex-1">
                <p className={cn("font-bold", !step.done && "text-foreground/80")}>
                  {step.label}
                  <span className="sr-only">{step.done ? " (concluído)" : " (em breve)"}</span>
                </p>
                <p className="truncate text-caption text-muted-foreground">{step.detail}</p>
              </div>
              {!step.done && (
                <Badge variant="neutral" className="shrink-0">
                  Em breve
                </Badge>
              )}
            </li>
          ))}
        </ol>
      </section>
    </>
  );
}
