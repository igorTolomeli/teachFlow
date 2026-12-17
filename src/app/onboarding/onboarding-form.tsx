"use client";

import { useActionState } from "react";

import { FormAlert } from "@/components/shared/form-alert";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Spinner } from "@/components/ui/spinner";
import { DEFAULT_TIMEZONE } from "@/modules/organizations/organization.schemas";
import { BRAZIL_TIME_ZONES } from "@/modules/organizations/timezones";

import { createOrganizationAction, type OnboardingState } from "./actions";

export function OnboardingForm() {
  const [state, formAction, pending] = useActionState<OnboardingState, FormData>(
    createOrganizationAction,
    {},
  );

  return (
    <form action={formAction} noValidate className="flex flex-col gap-6">
      <FormAlert message={state.message} />
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="name">Nome da organização</FieldLabel>
          <Input
            id="name"
            name="name"
            required
            maxLength={120}
            autoComplete="organization"
            placeholder="Ex.: Futevôlei Copacabana"
            defaultValue={state.values?.name}
            aria-invalid={!!state.fieldErrors?.name}
            aria-describedby="name-hint"
          />
          {state.fieldErrors?.name ? (
            <FieldError id="name-hint">{state.fieldErrors.name}</FieldError>
          ) : (
            <FieldDescription id="name-hint">
              Pode ser o nome da sua escola, arena ou o seu próprio nome.
            </FieldDescription>
          )}
        </Field>
        <Field>
          <FieldLabel htmlFor="timezone">Fuso horário das aulas</FieldLabel>
          <NativeSelect
            id="timezone"
            name="timezone"
            defaultValue={state.values?.timezone || DEFAULT_TIMEZONE}
            aria-invalid={!!state.fieldErrors?.timezone}
            aria-describedby={state.fieldErrors?.timezone ? "timezone-error" : undefined}
          >
            {BRAZIL_TIME_ZONES.map((zone) => (
              <NativeSelectOption key={zone.value} value={zone.value}>
                {zone.label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <FieldError id="timezone-error">{state.fieldErrors?.timezone}</FieldError>
        </Field>
      </FieldGroup>
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending && <Spinner />}
        {pending ? "Criando organização…" : "Concluir e acessar o painel"}
      </Button>
    </form>
  );
}
