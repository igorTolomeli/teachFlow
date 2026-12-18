"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useActionState, useState } from "react";

import { notifySuccess } from "@/components/shared/action-dialog";
import { FormAlert } from "@/components/shared/form-alert";
import { SelectField, TextAreaField, TextField } from "@/components/shared/form-fields";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldError, FieldGroup } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import type { FormState } from "@/lib/forms";
import { SERVICE_FORMAT_LABELS } from "@/modules/catalog/catalog.labels";

type ServiceOption = {
  id: string;
  name: string;
  modalityName: string;
  format: "INDIVIDUAL" | "GROUP";
  durationMinutes: number;
  capacity: number;
};

type StudentOption = { id: string; name: string; phone: string };

export type LessonFormValues = {
  format: "INDIVIDUAL" | "GROUP";
  locationId: string;
  teacherMembershipId: string;
  date: string;
  startTime: string;
  durationMinutes: number;
  capacity: number;
  title: string | null;
  notes: string | null;
};

/**
 * New lesson (service + students) or edit/reschedule of an existing one
 * (`initial` set: service and students are managed on the lesson page).
 */
export function LessonForm({
  action,
  services = [],
  locations,
  teachers,
  students = [],
  initial,
  defaults,
  cancelHref,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  services?: ServiceOption[];
  locations: { id: string; name: string }[];
  teachers: { membershipId: string; name: string }[];
  students?: StudentOption[];
  initial?: LessonFormValues;
  defaults: { teacherMembershipId: string; date: string; studentId?: string };
  cancelHref: string;
}) {
  const router = useRouter();
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    async (previous, formData) => {
      const result = await action(previous, formData);
      if (result.ok) {
        notifySuccess(result);
        if (result.next) router.push(result.next);
      }
      return result;
    },
    {},
  );
  const values = state.values;
  const errors = state.fieldErrors ?? {};

  const [serviceId, setServiceId] = useState(values?.serviceId ?? "");
  const service = services.find((option) => option.id === serviceId);
  const format = initial?.format ?? service?.format;
  const [duration, setDuration] = useState(
    values?.durationMinutes ?? (initial ? String(initial.durationMinutes) : ""),
  );
  const [capacity, setCapacity] = useState(
    values?.capacity ?? (initial ? String(initial.capacity) : ""),
  );

  function onServiceChange(id: string) {
    setServiceId(id);
    const next = services.find((option) => option.id === id);
    if (!next) return;
    setDuration(String(next.durationMinutes));
    setCapacity(String(next.capacity));
  }

  return (
    <form action={formAction} noValidate className="flex flex-col gap-6">
      <FormAlert message={state.ok ? undefined : state.message} />
      <FieldGroup>
        {!initial && (
          <SelectField
            label="Serviço"
            name="serviceId"
            placeholder="Selecione"
            options={services.map((option) => ({
              value: option.id,
              label: `${option.modalityName} · ${option.name} (${SERVICE_FORMAT_LABELS[option.format].toLowerCase()})`,
            }))}
            value={serviceId}
            onChange={(event) => onServiceChange(event.target.value)}
            error={errors.serviceId}
            description={
              service
                ? service.format === "INDIVIDUAL"
                  ? "Aula individual: um aluno."
                  : `Aula coletiva: até ${service.capacity} alunos por padrão.`
                : undefined
            }
          />
        )}

        <div className="grid gap-5 sm:grid-cols-2">
          <TextField
            label="Data"
            name="date"
            type="date"
            defaultValue={values?.date ?? initial?.date ?? defaults.date}
            error={errors.date}
          />
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Início"
              name="startTime"
              type="time"
              step={300}
              defaultValue={values?.startTime ?? initial?.startTime ?? ""}
              error={errors.startTime}
            />
            <TextField
              label="Duração (min)"
              name="durationMinutes"
              type="number"
              inputMode="numeric"
              min={5}
              max={1440}
              value={duration}
              onChange={(event) => setDuration(event.target.value)}
              error={errors.durationMinutes}
            />
          </div>
          <SelectField
            label="Local"
            name="locationId"
            placeholder="Selecione"
            options={locations.map((location) => ({ value: location.id, label: location.name }))}
            defaultValue={values?.locationId ?? initial?.locationId ?? ""}
            error={errors.locationId}
          />
          <SelectField
            label="Professor"
            name="teacherMembershipId"
            options={teachers.map((teacher) => ({
              value: teacher.membershipId,
              label: teacher.name,
            }))}
            defaultValue={
              values?.teacherMembershipId ??
              initial?.teacherMembershipId ??
              defaults.teacherMembershipId
            }
            error={errors.teacherMembershipId}
          />
          {format === "GROUP" && (
            <TextField
              label="Capacidade"
              name="capacity"
              type="number"
              inputMode="numeric"
              min={1}
              max={500}
              value={capacity}
              onChange={(event) => setCapacity(event.target.value)}
              error={errors.capacity}
            />
          )}
          <TextField
            label="Título (opcional)"
            name="title"
            maxLength={120}
            placeholder={service?.name}
            defaultValue={values?.title ?? initial?.title ?? ""}
            error={errors.title}
          />
        </div>

        {!initial && format === "INDIVIDUAL" && (
          <SelectField
            label="Aluno"
            name="studentIds"
            placeholder={students.length ? "Selecione" : "Nenhum aluno ativo"}
            options={students.map((student) => ({
              value: student.id,
              label: `${student.name} · ${student.phone}`,
            }))}
            defaultValue={values?.studentIds ?? defaults.studentId ?? ""}
            error={errors.studentIds}
          />
        )}
        {!initial && format === "GROUP" && (
          <StudentPicker
            students={students}
            error={errors.studentIds}
            initial={defaults.studentId}
          />
        )}

        <TextAreaField
          label="Observações (opcional)"
          name="notes"
          maxLength={2000}
          defaultValue={values?.notes ?? initial?.notes ?? ""}
          error={errors.notes}
        />
      </FieldGroup>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" asChild>
          <Link href={cancelHref}>Cancelar</Link>
        </Button>
        <Button type="submit" disabled={pending || (!initial && !service)}>
          {pending && <Spinner />}
          {initial ? "Salvar alterações" : "Agendar aula"}
        </Button>
      </div>
    </form>
  );
}

function StudentPicker({
  students,
  error,
  initial,
}: {
  students: StudentOption[];
  error?: string;
  initial?: string;
}) {
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Set<string>>(() => new Set(initial ? [initial] : []));
  const term = query.trim().toLowerCase();
  const digits = term.replace(/\D/g, "");

  function toggle(id: string, checked: boolean) {
    setSelected((current) => {
      const next = new Set(current);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  return (
    <Field>
      <p className="text-sm font-bold" id="students-label">
        Alunos (opcional)
      </p>
      <FieldDescription>
        {selected.size} selecionado(s). Vagas restantes ficam abertas para novos agendamentos.
      </FieldDescription>
      {students.length > 8 && (
        <>
          <label htmlFor="student-search" className="sr-only">
            Filtrar alunos
          </label>
          <Input
            id="student-search"
            type="search"
            placeholder="Filtrar por nome ou telefone"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
          />
        </>
      )}
      <ul
        aria-labelledby="students-label"
        className="max-h-64 divide-y divide-border overflow-y-auto rounded-lg border border-border"
      >
        {students.length === 0 && (
          <li className="px-3 py-3 text-caption text-muted-foreground">
            Nenhum aluno ativo cadastrado.
          </li>
        )}
        {students.map((student) => {
          const visible =
            !term ||
            selected.has(student.id) ||
            student.name.toLowerCase().includes(term) ||
            (digits !== "" && student.phone.replace(/\D/g, "").includes(digits));
          const id = `student-${student.id}`;
          return (
            <li key={student.id} hidden={!visible} className="flex items-center gap-3 px-3 py-2.5">
              <Checkbox
                id={id}
                name="studentIds"
                value={student.id}
                checked={selected.has(student.id)}
                onChange={(event) => toggle(student.id, event.target.checked)}
              />
              <label htmlFor={id} className="flex-1 cursor-pointer text-sm">
                <span className="font-bold">{student.name}</span>
                <span className="ml-2 text-caption text-muted-foreground tabular-nums">
                  {student.phone}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <FieldError>{error}</FieldError>
    </Field>
  );
}
