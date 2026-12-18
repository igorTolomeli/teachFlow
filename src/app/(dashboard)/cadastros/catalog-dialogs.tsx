"use client";

import { useState } from "react";

import { ActionDialog } from "@/components/shared/action-dialog";
import { SelectField, TextAreaField, TextField } from "@/components/shared/form-fields";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, FieldDescription, FieldGroup } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import type { FormState } from "@/lib/forms";
import { centsToInput } from "@/lib/money";
import { SERVICE_FORMAT_LABELS } from "@/modules/catalog/catalog.labels";

type Action = (previous: FormState, formData: FormData) => Promise<FormState>;

type Common = { trigger: React.ReactNode; action: Action };

export function ModalityDialog({
  trigger,
  action,
  modality,
}: Common & { modality?: { id: string; name: string; description: string | null } }) {
  return (
    <ActionDialog
      trigger={trigger}
      action={action}
      title={modality ? "Editar modalidade" : "Nova modalidade"}
      description="A atividade esportiva: futevôlei, beach tennis, natação…"
      submitLabel={modality ? "Salvar" : "Criar modalidade"}
    >
      {(state) => (
        <FieldGroup>
          <TextField
            idPrefix="modality"
            label="Nome"
            name="name"
            required
            maxLength={80}
            placeholder="Ex.: Futevôlei"
            defaultValue={state.values?.name ?? modality?.name}
            error={state.fieldErrors?.name}
          />
          <TextAreaField
            idPrefix="modality"
            label="Descrição (opcional)"
            name="description"
            maxLength={500}
            defaultValue={state.values?.description ?? modality?.description ?? ""}
            error={state.fieldErrors?.description}
          />
        </FieldGroup>
      )}
    </ActionDialog>
  );
}

export type ServiceFormValues = {
  id: string;
  name: string;
  description: string | null;
  modalityId: string;
  format: "INDIVIDUAL" | "GROUP";
  durationMinutes: number;
  capacity: number;
  priceCents: number;
};

export function ServiceDialog({
  trigger,
  action,
  service,
  modalities,
}: Common & { service?: ServiceFormValues; modalities: { id: string; name: string }[] }) {
  return (
    <ActionDialog
      trigger={trigger}
      action={action}
      wide
      title={service ? "Editar serviço" : "Novo serviço"}
      description="O que você oferece: aula experimental, individual, em dupla, coletiva…"
      submitLabel={service ? "Salvar" : "Criar serviço"}
    >
      {(state) => <ServiceFields state={state} service={service} modalities={modalities} />}
    </ActionDialog>
  );
}

function ServiceFields({
  state,
  service,
  modalities,
}: {
  state: FormState;
  service?: ServiceFormValues;
  modalities: { id: string; name: string }[];
}) {
  const [format, setFormat] = useState(state.values?.format ?? service?.format ?? "GROUP");
  const errors = state.fieldErrors ?? {};
  return (
    <FieldGroup>
      <SelectField
        idPrefix="service"
        label="Modalidade"
        name="modalityId"
        placeholder="Selecione"
        options={modalities.map((modality) => ({ value: modality.id, label: modality.name }))}
        defaultValue={state.values?.modalityId ?? service?.modalityId ?? ""}
        error={errors.modalityId}
        description={service ? "Não muda depois que houver turmas ou aulas." : undefined}
      />
      <TextField
        idPrefix="service"
        label="Nome"
        name="name"
        maxLength={80}
        placeholder="Ex.: Aula coletiva"
        defaultValue={state.values?.name ?? service?.name}
        error={errors.name}
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <SelectField
          idPrefix="service"
          label="Formato"
          name="format"
          options={Object.entries(SERVICE_FORMAT_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
          value={format}
          onChange={(event) => setFormat(event.target.value)}
          error={errors.format}
        />
        <TextField
          idPrefix="service"
          label="Duração (min)"
          name="durationMinutes"
          type="number"
          inputMode="numeric"
          min={5}
          max={1440}
          defaultValue={state.values?.durationMinutes ?? service?.durationMinutes ?? 60}
          error={errors.durationMinutes}
        />
        {format === "GROUP" && (
          <TextField
            idPrefix="service"
            label="Capacidade (alunos)"
            name="capacity"
            type="number"
            inputMode="numeric"
            min={2}
            max={500}
            defaultValue={
              state.values?.capacity ?? (service && service.capacity > 1 ? service.capacity : 8)
            }
            error={errors.capacity}
          />
        )}
        <TextField
          idPrefix="service"
          label="Valor (R$)"
          name="price"
          inputMode="decimal"
          placeholder="0,00"
          defaultValue={state.values?.price ?? (service ? centsToInput(service.priceCents) : "")}
          error={errors.price}
        />
      </div>
      <TextAreaField
        idPrefix="service"
        label="Descrição (opcional)"
        name="description"
        maxLength={500}
        defaultValue={state.values?.description ?? service?.description ?? ""}
        error={errors.description}
      />
    </FieldGroup>
  );
}

export function LocationDialog({
  trigger,
  action,
  location,
}: Common & {
  location?: {
    id: string;
    name: string;
    address: string | null;
    notes: string | null;
    allowsConcurrentLessons: boolean;
  };
}) {
  return (
    <ActionDialog
      trigger={trigger}
      action={action}
      title={location ? "Editar local" : "Novo local"}
      description="Onde as aulas acontecem: arena, quadra, clube, piscina…"
      submitLabel={location ? "Salvar" : "Criar local"}
    >
      {(state) => {
        const concurrent = state.values
          ? state.values.allowsConcurrentLessons === "on"
          : (location?.allowsConcurrentLessons ?? false);
        return (
          <FieldGroup>
            <TextField
              idPrefix="location"
              label="Nome"
              name="name"
              maxLength={80}
              placeholder="Ex.: Arena Leblon"
              defaultValue={state.values?.name ?? location?.name}
              error={state.fieldErrors?.name}
            />
            <TextField
              idPrefix="location"
              label="Endereço (opcional)"
              name="address"
              maxLength={300}
              defaultValue={state.values?.address ?? location?.address ?? ""}
              error={state.fieldErrors?.address}
            />
            <TextAreaField
              idPrefix="location"
              label="Observações (opcional)"
              name="notes"
              maxLength={1000}
              defaultValue={state.values?.notes ?? location?.notes ?? ""}
              error={state.fieldErrors?.notes}
            />
            <Field>
              <div className="flex items-start gap-3">
                <Checkbox
                  id="location-allowsConcurrentLessons"
                  name="allowsConcurrentLessons"
                  defaultChecked={concurrent}
                  aria-describedby="location-concurrent-hint"
                  className="mt-0.5"
                />
                <div className="flex flex-col gap-1">
                  <Label htmlFor="location-allowsConcurrentLessons">
                    Permite aulas simultâneas
                  </Label>
                  <FieldDescription id="location-concurrent-hint">
                    Marque se o local tem várias quadras ou espaços. Sem isso, duas aulas no mesmo
                    horário aqui são bloqueadas.
                  </FieldDescription>
                </div>
              </div>
            </Field>
          </FieldGroup>
        );
      }}
    </ActionDialog>
  );
}

export function StatusDialog({
  trigger,
  action,
  title,
  description,
  activate,
}: {
  trigger: React.ReactNode;
  action: () => Promise<FormState>;
  title: string;
  description: string;
  activate: boolean;
}) {
  return (
    <ActionDialog
      trigger={trigger}
      action={action}
      title={title}
      description={description}
      submitLabel={activate ? "Reativar" : "Desativar"}
      submitVariant={activate ? "secondary" : "destructive"}
    />
  );
}
