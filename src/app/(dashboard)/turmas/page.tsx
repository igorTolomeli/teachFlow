import { ChevronRightIcon, PlusIcon, UsersRoundIcon } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { ClassStatusBadge } from "@/components/shared/status-badges";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { requireOrganizationContext } from "@/lib/auth/session";
import { classPath, routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { listClasses } from "@/modules/classes/class.service";

export const metadata: Metadata = { title: "Turmas" };

const FILTERS = [
  { value: "ACTIVE", label: "Ativas" },
  { value: "INACTIVE", label: "Pausadas" },
  { value: "ENDED", label: "Encerradas" },
] as const;

export default async function ClassesPage(props: PageProps<"/turmas">) {
  const { context } = await requireOrganizationContext();
  const params = await props.searchParams;
  const requested = Array.isArray(params.status) ? params.status[0] : params.status;
  const status = FILTERS.find((filter) => filter.value === requested)?.value ?? "ACTIVE";
  const classes = await listClasses(context, { status });

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader title="Turmas" description="Horários fixos, alunos matriculados e vagas." />
        <Button asChild>
          <Link href={routes.newClass}>
            <PlusIcon />
            Nova turma
          </Link>
        </Button>
      </div>

      <nav
        aria-label="Status das turmas"
        className="mb-4 flex gap-1 rounded-lg bg-muted p-1 sm:w-fit"
      >
        {FILTERS.map((filter) => (
          <Link
            key={filter.value}
            href={
              filter.value === "ACTIVE"
                ? routes.classes
                : `${routes.classes}?status=${filter.value}`
            }
            aria-current={filter.value === status ? "page" : undefined}
            className={cn(
              "flex-1 rounded-md px-4 py-2 text-center text-sm font-bold text-muted-foreground transition-colors sm:flex-none",
              filter.value === status && "bg-card text-foreground shadow-xs",
            )}
          >
            {filter.label}
          </Link>
        ))}
      </nav>

      {classes.length === 0 ? (
        <EmptyState
          icon={UsersRoundIcon}
          title={status === "ACTIVE" ? "Nenhuma turma ativa" : "Nenhuma turma aqui"}
          description={
            status === "ACTIVE"
              ? "Crie uma turma com dias e horários fixos; as aulas são geradas automaticamente na agenda."
              : "Turmas pausadas ou encerradas aparecem neste filtro."
          }
          action={
            status === "ACTIVE" ? (
              <Button asChild>
                <Link href={routes.newClass}>
                  <PlusIcon />
                  Criar turma
                </Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {classes.map((item) => (
            <Card key={item.id} className="gap-0 p-0">
              <Link
                href={classPath(item.id)}
                className="group flex items-center gap-3 rounded-xl p-4 outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/40 sm:p-5"
              >
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-bold">
                    <span className="truncate">{item.name}</span>
                    {item.status !== "ACTIVE" && <ClassStatusBadge status={item.status} />}
                  </p>
                  <p className="mt-1 text-sm font-bold tabular-nums">{item.scheduleLabel}</p>
                  <p className="mt-0.5 truncate text-caption text-muted-foreground">
                    {item.modalityName} · {item.locationName} · {item.teacherName}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-subtitle tabular-nums">
                    {item.enrolled}/{item.capacity}
                  </p>
                  <p className="text-caption text-muted-foreground">
                    {item.spotsLeft === 0 ? "Lotada" : `${item.spotsLeft} vaga(s)`}
                  </p>
                </div>
                <ChevronRightIcon
                  className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
