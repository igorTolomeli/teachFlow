"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";

import { ActionDialog, notifySuccess } from "@/components/shared/action-dialog";
import { FormAlert } from "@/components/shared/form-alert";
import { SelectField, TextAreaField, TextField } from "@/components/shared/form-fields";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import type { FormState } from "@/lib/forms";
import { ATTENDANCE_LABELS } from "@/modules/lessons/lesson.labels";
import { ATTENDANCE_STATUSES } from "@/modules/lessons/lesson.schemas";

type Action = (previous: FormState, formData: FormData) => Promise<FormState>;
type Option = { value: string; label: string };

export function CancelLessonDialog({
  action,
  individual,
}: {
  action: Action;
  individual: boolean;
}) {
  return (
    <ActionDialog
      trigger={<Button variant="ghost">Cancelar aula</Button>}
      title="Cancelar aula?"
      description={
        individual
          ? "A aula fica no histórico como cancelada e pode receber uma reposição."
          : "A aula fica no histórico como cancelada para todos os alunos e pode receber uma reposição."
      }
      submitLabel="Cancelar aula"
      submitVariant="destructive"
      action={action}
    >
      {(state) => (
        <TextField
          label="Motivo (opcional)"
          name="reason"
          idPrefix="cancel"
          maxLength={300}
          placeholder="Ex.: chuva, feriado"
          defaultValue={state.values?.reason ?? ""}
          error={state.fieldErrors?.reason}
        />
      )}
    </ActionDialog>
  );
}

export function MakeupDialog({
  action,
  locations,
  defaults,
}: {
  action: Action;
  locations: Option[];
  defaults: { locationId: string; durationMinutes: number; date: string };
}) {
  const router = useRouter();
  return (
    <ActionDialog
      trigger={<Button>Agendar reposição</Button>}
      title="Agendar reposição"
      description="Cria uma nova aula com o mesmo serviço, professor e alunos que estavam na aula cancelada."
      submitLabel="Agendar reposição"
      action={async (previous, formData) => {
        const result = await action(previous, formData);
        if (result.ok && result.next) router.push(result.next);
        return result;
      }}
      wide
    >
      {(state) => (
        <>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Data"
              name="date"
              type="date"
              idPrefix="makeup"
              defaultValue={state.values?.date ?? defaults.date}
              error={state.fieldErrors?.date}
            />
            <TextField
              label="Início"
              name="startTime"
              type="time"
              step={300}
              idPrefix="makeup"
              defaultValue={state.values?.startTime ?? ""}
              error={state.fieldErrors?.startTime}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <SelectField
              label="Local"
              name="locationId"
              idPrefix="makeup"
              options={locations}
              defaultValue={state.values?.locationId ?? defaults.locationId}
              error={state.fieldErrors?.locationId}
            />
            <TextField
              label="Duração (min)"
              name="durationMinutes"
              type="number"
              inputMode="numeric"
              min={5}
              max={1440}
              idPrefix="makeup"
              defaultValue={state.values?.durationMinutes ?? String(defaults.durationMinutes)}
              error={state.fieldErrors?.durationMinutes}
            />
          </div>
          <TextAreaField
            label="Observações (opcional)"
            name="notes"
            idPrefix="makeup"
            maxLength={2000}
            defaultValue={state.values?.notes ?? ""}
            error={state.fieldErrors?.notes}
          />
        </>
      )}
    </ActionDialog>
  );
}

export function AddParticipantDialog({
  action,
  students,
  spotsLeft,
}: {
  action: Action;
  students: Option[];
  spotsLeft: number;
}) {
  return (
    <ActionDialog
      trigger={
        <Button size="sm" disabled={spotsLeft === 0}>
          {spotsLeft === 0 ? "Aula lotada" : "Adicionar aluno"}
        </Button>
      }
      title="Adicionar aluno"
      description="Ocupa uma vaga desta aula. Conflitos de horário do aluno são verificados."
      submitLabel="Adicionar"
      action={action}
    >
      {(state) => (
        <SelectField
          label="Aluno"
          name="studentId"
          idPrefix="add-participant"
          placeholder={students.length ? "Selecione" : "Nenhum aluno ativo disponível"}
          options={students}
          defaultValue={state.values?.studentId ?? ""}
          error={state.fieldErrors?.studentId}
        />
      )}
    </ActionDialog>
  );
}

export function MoveParticipantDialog({
  action,
  studentName,
  lessons,
}: {
  action: Action;
  studentName: string;
  lessons: Option[];
}) {
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm">
          Remarcar
        </Button>
      }
      title={`Remarcar ${studentName}`}
      description="Move o aluno para outra aula com vaga (mesma modalidade), liberando a vaga desta."
      submitLabel="Remarcar"
      action={action}
    >
      {(state) => (
        <SelectField
          label="Nova aula"
          name="toLessonId"
          idPrefix="move"
          placeholder={lessons.length ? "Selecione" : "Nenhuma aula com vaga nos próximos 30 dias"}
          options={lessons}
          defaultValue={state.values?.toLessonId ?? ""}
          error={state.fieldErrors?.toLessonId}
        />
      )}
    </ActionDialog>
  );
}

const ATTENDANCE_OPTIONS = [
  ...ATTENDANCE_STATUSES.map((value) => ({ value, label: ATTENDANCE_LABELS[value] })),
  { value: "", label: "—" },
];

export function AttendanceForm({
  action,
  participants,
}: {
  action: Action;
  participants: { studentId: string; studentName: string; attendance: string | null }[];
}) {
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    async (previous, formData) => {
      const result = await action(previous, formData);
      if (result.ok) notifySuccess(result);
      return result;
    },
    {},
  );

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <FormAlert message={state.ok ? undefined : state.message} />
      <ul className="divide-y divide-border">
        {participants.map((participant) => {
          const current = state.values
            ? (state.values[`attendance-${participant.studentId}`] ?? "")
            : (participant.attendance ?? "");
          return (
            <li
              key={participant.studentId}
              className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center"
            >
              <span className="min-w-0 flex-1 truncate text-sm font-bold">
                {participant.studentName}
              </span>
              <fieldset className="flex gap-1 rounded-lg bg-muted p-1">
                <legend className="sr-only">Presença de {participant.studentName}</legend>
                {ATTENDANCE_OPTIONS.map((option) => (
                  <label
                    key={option.value}
                    className="flex-1 cursor-pointer rounded-md px-3 py-1.5 text-center text-xs font-bold text-muted-foreground transition-colors has-checked:bg-card has-checked:text-foreground has-checked:shadow-xs has-focus-visible:ring-3 has-focus-visible:ring-ring/40 sm:flex-none"
                  >
                    <input
                      type="radio"
                      name={`attendance-${participant.studentId}`}
                      value={option.value}
                      defaultChecked={current === option.value}
                      className="sr-only"
                    />
                    {option.label}
                  </label>
                ))}
              </fieldset>
            </li>
          );
        })}
      </ul>
      <Button type="submit" variant="secondary" disabled={pending} className="self-end">
        {pending && <Spinner />}
        Salvar presença
      </Button>
    </form>
  );
}
