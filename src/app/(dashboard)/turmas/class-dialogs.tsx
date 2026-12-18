"use client";

import { ActionDialog } from "@/components/shared/action-dialog";
import { SelectField, TextField } from "@/components/shared/form-fields";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/forms";

type Action = (previous: FormState, formData: FormData) => Promise<FormState>;

export function EnrollDialog({
  action,
  students,
  spotsLeft,
}: {
  action: Action;
  students: { id: string; label: string }[];
  spotsLeft: number;
}) {
  return (
    <ActionDialog
      trigger={
        <Button size="sm" disabled={spotsLeft === 0}>
          {spotsLeft === 0 ? "Turma lotada" : "Matricular aluno"}
        </Button>
      }
      title="Matricular aluno"
      description="O aluno entra nas próximas aulas da turma em que não tiver outro compromisso no horário."
      submitLabel="Matricular"
      action={action}
    >
      {(state) => (
        <SelectField
          label="Aluno"
          name="studentId"
          idPrefix="enroll"
          placeholder={students.length ? "Selecione" : "Nenhum aluno ativo disponível"}
          options={students.map((student) => ({ value: student.id, label: student.label }))}
          defaultValue={state.values?.studentId ?? ""}
          error={state.fieldErrors?.studentId}
        />
      )}
    </ActionDialog>
  );
}

export function EndEnrollmentDialog({
  action,
  studentName,
}: {
  action: Action;
  studentName: string;
}) {
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm">
          Encerrar
        </Button>
      }
      title={`Encerrar matrícula de ${studentName}?`}
      description="As vagas nas próximas aulas são liberadas. O histórico de aulas e presença é mantido."
      submitLabel="Encerrar matrícula"
      submitVariant="destructive"
      action={action}
    >
      {(state) => (
        <TextField
          label="Motivo (opcional)"
          name="reason"
          idPrefix="end-enrollment"
          maxLength={200}
          defaultValue={state.values?.reason ?? ""}
          error={state.fieldErrors?.reason}
        />
      )}
    </ActionDialog>
  );
}
