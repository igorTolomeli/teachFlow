import { ChevronRightIcon, ContactRoundIcon, PlusIcon, SearchIcon } from "lucide-react";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { PageHeader } from "@/components/shared/page-header";
import { ActiveStatusBadge } from "@/components/shared/status-badges";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { requireOrganizationContext } from "@/lib/auth/session";
import { routes, studentPath } from "@/lib/routes";
import { formatPhone } from "@/modules/students/phone";
import { listStudents } from "@/modules/students/student.service";

export const metadata: Metadata = { title: "Alunos" };

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "Ativos" },
  { value: "INACTIVE", label: "Inativos" },
  { value: "ALL", label: "Todos" },
];

function single(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function StudentsPage(props: PageProps<"/alunos">) {
  const { context } = await requireOrganizationContext();
  const params = await props.searchParams;
  const query = single(params.busca) ?? "";
  const status = single(params.status) ?? "ACTIVE";
  const { students, limited } = await listStudents(context, { query, status });
  const filtered = query !== "" || status !== "ACTIVE";

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <PageHeader title="Alunos" description="Cadastro, turmas e histórico de cada aluno." />
        <Button asChild>
          <Link href={routes.newStudent}>
            <PlusIcon />
            Novo aluno
          </Link>
        </Button>
      </div>

      <Form action="" className="mb-4 flex flex-col gap-2 sm:flex-row" role="search">
        <label htmlFor="busca" className="sr-only">
          Buscar por nome ou telefone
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
            placeholder="Buscar por nome ou telefone"
            className="pl-10"
          />
        </div>
        <label htmlFor="status" className="sr-only">
          Status
        </label>
        <NativeSelect id="status" name="status" defaultValue={status} className="sm:w-40">
          {STATUS_OPTIONS.map((option) => (
            <NativeSelectOption key={option.value} value={option.value}>
              {option.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        <Button type="submit" variant="secondary">
          Filtrar
        </Button>
      </Form>

      {students.length === 0 ? (
        <EmptyState
          icon={ContactRoundIcon}
          title={filtered ? "Nenhum aluno encontrado" : "Nenhum aluno cadastrado"}
          description={
            filtered
              ? "Revise a busca ou o filtro de status."
              : "Cadastre seus alunos com nome e telefone para matriculá-los em turmas e aulas."
          }
          action={
            filtered ? (
              <Button variant="outline" asChild>
                <Link href={routes.students}>Limpar filtros</Link>
              </Button>
            ) : (
              <Button asChild>
                <Link href={routes.newStudent}>
                  <PlusIcon />
                  Cadastrar aluno
                </Link>
              </Button>
            )
          }
        />
      ) : (
        <Card className="gap-0 p-2 sm:p-3">
          <ul className="divide-y divide-border">
            {students.map((student) => (
              <li key={student.id}>
                <Link
                  href={studentPath(student.id)}
                  className="group flex items-center gap-3 rounded-lg px-2 py-3 outline-none hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/40"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-extrabold">
                    {student.name.charAt(0).toUpperCase()}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold">{student.name}</p>
                    <p className="truncate text-caption text-muted-foreground tabular-nums">
                      {formatPhone(student.phone)}
                    </p>
                  </div>
                  {student.status === "INACTIVE" && <ActiveStatusBadge status={student.status} />}
                  <ChevronRightIcon
                    className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5"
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
          Mostrando os primeiros {students.length} alunos. Use a busca para encontrar outros.
        </p>
      )}
    </>
  );
}
