"use client";

import Link from "next/link";
import { useActionState } from "react";

import { FormAlert } from "@/components/shared/form-alert";
import { SelectField, TextAreaField, TextField } from "@/components/shared/form-fields";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import type { FormState } from "@/lib/forms";

type Option = { value: string; label: string };

export function ChargeForm({
  action,
  students,
  services,
  classes,
  lessons,
  defaultStudentId,
  cancelHref,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  students: Option[];
  services: Option[];
  classes: Option[];
  lessons: Option[];
  defaultStudentId?: string;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  const values = state.values;
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} noValidate className="flex flex-col gap-6">
      <FormAlert message={state.message} />
      <FieldGroup>
        <SelectField
          label="Aluno"
          name="studentId"
          placeholder={students.length ? "Selecione" : "Nenhum aluno cadastrado"}
          options={students}
          defaultValue={values?.studentId ?? defaultStudentId ?? ""}
          error={errors.studentId}
        />
        <TextField
          label="Descrição"
          name="description"
          autoComplete="off"
          maxLength={200}
          placeholder="Ex.: Mensalidade dezembro"
          defaultValue={values?.description ?? ""}
          error={errors.description}
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="Valor (R$)"
            name="amount"
            inputMode="decimal"
            autoComplete="off"
            placeholder="150,00"
            defaultValue={values?.amount ?? ""}
            error={errors.amount}
            description="Use reais, por exemplo 150,00."
          />
          <TextField
            label="Vencimento"
            name="dueDate"
            type="date"
            defaultValue={values?.dueDate ?? ""}
            error={errors.dueDate}
          />
        </div>
        <TextAreaField
          label="Observações (opcional)"
          name="notes"
          maxLength={2000}
          defaultValue={values?.notes ?? ""}
          error={errors.notes}
        />
        <SelectField
          label="Serviço (opcional)"
          name="serviceId"
          placeholder="Nenhum"
          options={services}
          defaultValue={values?.serviceId ?? ""}
          error={errors.serviceId}
        />
        <SelectField
          label="Turma (opcional)"
          name="classId"
          placeholder="Nenhuma"
          options={classes}
          defaultValue={values?.classId ?? ""}
          error={errors.classId}
        />
        <SelectField
          label="Aula (opcional)"
          name="lessonId"
          placeholder="Nenhuma"
          options={lessons}
          defaultValue={values?.lessonId ?? ""}
          error={errors.lessonId}
        />
      </FieldGroup>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" asChild>
          <Link href={cancelHref}>Cancelar</Link>
        </Button>
        <Button type="submit" disabled={pending || students.length === 0}>
          {pending && <Spinner />}
          Criar cobrança
        </Button>
      </div>
    </form>
  );
}
