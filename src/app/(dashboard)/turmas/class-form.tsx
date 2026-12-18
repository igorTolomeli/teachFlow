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
import { WEEKDAY_LABELS, WEEKDAY_ORDER } from "@/modules/classes/class.schemas";

type ServiceOption = {
  id: string;
  name: string;
  modalityName: string;
  format: "INDIVIDUAL" | "GROUP";
  durationMinutes: number;
  capacity: number;
};

export type ClassFormValues = {
  name: string;
  description: string | null;
  serviceId: string;
  locationId: string;
  teacherMembershipId: string;
  capacity: number;
  durationMinutes: number;
  startDate: string;
  endDate: string | null;
  schedules: { weekday: number; startTime: string }[];
};

export function ClassForm({
  action,
  services,
  locations,
  teachers,
  initial,
  cancelHref,
  defaultTeacherId,
  defaultStartDate,
}: {
  action: (previous: FormState, formData: FormData) => Promise<FormState>;
  services: ServiceOption[];
  locations: { id: string; name: string }[];
  teachers: { membershipId: string; name: string }[];
  initial?: ClassFormValues;
  cancelHref: string;
  defaultTeacherId: string;
  defaultStartDate: string;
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

  const initialService = values?.serviceId ?? initial?.serviceId ?? "";
  const [serviceId, setServiceId] = useState(initialService);
  const [duration, setDuration] = useState(
    values?.durationMinutes ?? String(initial?.durationMinutes ?? ""),
  );
  const [capacity, setCapacity] = useState(values?.capacity ?? String(initial?.capacity ?? ""));
  const service = services.find((option) => option.id === serviceId);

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
        <TextField
          label="Nome da turma"
          name="name"
          maxLength={120}
          placeholder="Ex.: Iniciantes — seg e qua 18h"
          defaultValue={values?.name ?? initial?.name}
          error={errors.name}
        />
        <div className="grid gap-5 sm:grid-cols-2">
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
            description={service ? `Modalidade: ${service.modalityName}` : undefined}
          />
          <SelectField
            label="Local"
            name="locationId"
            placeholder="Selecione"
            options={locations.map((location) => ({ value: location.id, label: location.name }))}
            defaultValue={values?.locationId ?? initial?.locationId ?? ""}
            error={errors.locationId}
          />
          <SelectField
            label="Professor responsável"
            name="teacherMembershipId"
            options={teachers.map((teacher) => ({
              value: teacher.membershipId,
              label: teacher.name,
            }))}
            defaultValue={
              values?.teacherMembershipId ?? initial?.teacherMembershipId ?? defaultTeacherId
            }
            error={errors.teacherMembershipId}
          />
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Capacidade"
              name="capacity"
              type="number"
              inputMode="numeric"
              min={1}
              max={500}
              value={capacity}
              onChange={(event) => setCapacity(event.target.value)}
              readOnly={service?.format === "INDIVIDUAL"}
              error={errors.capacity}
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
          <TextField
            label="Início"
            name="startDate"
            type="date"
            defaultValue={values?.startDate ?? initial?.startDate ?? defaultStartDate}
            error={errors.startDate}
          />
          <TextField
            label="Término (opcional)"
            name="endDate"
            type="date"
            defaultValue={values?.endDate ?? initial?.endDate ?? ""}
            error={errors.endDate}
            description="Sem término, as aulas são geradas continuamente."
          />
        </div>

        <Field>
          <p className="text-sm font-bold" id="schedule-label">
            Dias e horários
          </p>
          <FieldDescription>
            Marque os dias da semana e o horário de início de cada um.
          </FieldDescription>
          <ul aria-labelledby="schedule-label" className="grid gap-2 sm:grid-cols-2">
            {WEEKDAY_ORDER.map((weekday) => (
              <WeekdayRow
                key={weekday}
                weekday={weekday}
                initialChecked={
                  values
                    ? values[`day-${weekday}`] === "on"
                    : !!initial?.schedules.some((slot) => slot.weekday === weekday)
                }
                initialTime={
                  values?.[`time-${weekday}`] ??
                  initial?.schedules.find((slot) => slot.weekday === weekday)?.startTime ??
                  ""
                }
              />
            ))}
          </ul>
          <FieldError>{errors.schedules}</FieldError>
        </Field>

        <TextAreaField
          label="Descrição (opcional)"
          name="description"
          maxLength={1000}
          defaultValue={values?.description ?? initial?.description ?? ""}
          error={errors.description}
        />
      </FieldGroup>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="outline" asChild>
          <Link href={cancelHref}>Cancelar</Link>
        </Button>
        <Button type="submit" disabled={pending}>
          {pending && <Spinner />}
          {initial ? "Salvar alterações" : "Criar turma"}
        </Button>
      </div>
    </form>
  );
}

function WeekdayRow({
  weekday,
  initialChecked,
  initialTime,
}: {
  weekday: number;
  initialChecked: boolean;
  initialTime: string;
}) {
  const [checked, setChecked] = useState(initialChecked);
  const id = `day-${weekday}`;
  return (
    <li className="flex h-12 items-center gap-3 rounded-lg border border-border bg-card px-3">
      <Checkbox
        id={id}
        name={id}
        checked={checked}
        onChange={(event) => setChecked(event.target.checked)}
      />
      <label htmlFor={id} className="flex-1 cursor-pointer text-sm font-bold">
        {WEEKDAY_LABELS[weekday]}
      </label>
      <label htmlFor={`time-${weekday}`} className="sr-only">
        Horário de {WEEKDAY_LABELS[weekday]}
      </label>
      <Input
        id={`time-${weekday}`}
        name={`time-${weekday}`}
        type="time"
        step={300}
        defaultValue={initialTime}
        disabled={!checked}
        className="h-9 w-28"
      />
    </li>
  );
}
