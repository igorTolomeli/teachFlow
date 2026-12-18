"use client";

import Link from "next/link";
import { useActionState } from "react";

import { FormAlert } from "@/components/shared/form-alert";
import { TextAreaField, TextField } from "@/components/shared/form-fields";
import { Button } from "@/components/ui/button";
import { FieldGroup } from "@/components/ui/field";
import { Spinner } from "@/components/ui/spinner";
import type { FormState } from "@/lib/forms";

type StudentValues = {
  name: string;
  phone: string;
  email: string | null;
  birthDate: string | null;
  notes: string | null;
};

export function StudentForm({
  action,
  student,
  cancelHref,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  student?: StudentValues;
  cancelHref: string;
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(action, {});
  const values = state.values;
  const errors = state.fieldErrors ?? {};

  return (
    <form action={formAction} noValidate className="flex flex-col gap-6">
      <FormAlert message={state.message} />
      <FieldGroup>
        <TextField
          label="Nome completo"
          name="name"
          autoComplete="off"
          maxLength={120}
          defaultValue={values?.name ?? student?.name}
          error={errors.name}
        />
        <TextField
          label="Telefone (WhatsApp)"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="off"
          placeholder="(21) 98765-4321"
          defaultValue={values?.phone ?? student?.phone}
          error={errors.phone}
          description="Com DDD. Para números de fora do Brasil, use + e o código do país."
        />
        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="E-mail (opcional)"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="off"
            defaultValue={values?.email ?? student?.email ?? ""}
            error={errors.email}
          />
          <TextField
            label="Data de nascimento (opcional)"
            name="birthDate"
            type="date"
            defaultValue={values?.birthDate ?? student?.birthDate ?? ""}
            error={errors.birthDate}
          />
        </div>
        <TextAreaField
          label="Observações (opcional)"
          name="notes"
          maxLength={2000}
          placeholder="Ex.: nível, objetivos, restrições"
          defaultValue={values?.notes ?? student?.notes ?? ""}
          error={errors.notes}
        />
      </FieldGroup>
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" asChild>
          <Link href={cancelHref}>Cancelar</Link>
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Spinner />}
          {student ? "Salvar alterações" : "Cadastrar aluno"}
        </Button>
      </div>
    </form>
  );
}
