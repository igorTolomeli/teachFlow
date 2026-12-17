"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

import { FormAlert } from "@/components/shared/form-alert";
import { PasswordInput } from "@/components/shared/password-input";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { authClient } from "@/lib/auth/auth-client";
import { getAuthErrorMessage } from "@/lib/auth/auth-errors";
import { PASSWORD_MIN_LENGTH, signUpSchema } from "@/lib/auth/auth.schemas";
import { firstFieldErrors, type FieldErrors } from "@/lib/forms";
import { routes } from "@/lib/routes";

type Field = "name" | "email" | "password";

export function SignUpForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors<Field>>({});

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const parsed = signUpSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) {
      setFieldErrors(firstFieldErrors<Field>(parsed.error));
      return;
    }
    setFieldErrors({});
    setPending(true);

    const { error } = await authClient.signUp.email(parsed.data);
    if (error) {
      setFormError(getAuthErrorMessage(error));
      setPending(false);
      return;
    }

    router.replace(routes.onboarding);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-6">
      <FormAlert message={formError} />
      <FieldGroup>
        <Field>
          <FieldLabel htmlFor="name">Nome</FieldLabel>
          <Input
            id="name"
            name="name"
            autoComplete="name"
            placeholder="Como seus alunos te chamam"
            aria-invalid={!!fieldErrors.name}
            aria-describedby={fieldErrors.name ? "name-error" : undefined}
          />
          <FieldError id="name-error">{fieldErrors.name}</FieldError>
        </Field>
        <Field>
          <FieldLabel htmlFor="email">E-mail</FieldLabel>
          <Input
            id="email"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="voce@exemplo.com"
            aria-invalid={!!fieldErrors.email}
            aria-describedby={fieldErrors.email ? "email-error" : undefined}
          />
          <FieldError id="email-error">{fieldErrors.email}</FieldError>
        </Field>
        <Field>
          <FieldLabel htmlFor="password">Senha</FieldLabel>
          <PasswordInput
            id="password"
            name="password"
            autoComplete="new-password"
            aria-invalid={!!fieldErrors.password}
            aria-describedby="password-hint"
          />
          {fieldErrors.password ? (
            <FieldError id="password-hint">{fieldErrors.password}</FieldError>
          ) : (
            <FieldDescription id="password-hint">
              Mínimo de {PASSWORD_MIN_LENGTH} caracteres.
            </FieldDescription>
          )}
        </Field>
      </FieldGroup>
      <Button type="submit" size="lg" disabled={pending} className="w-full">
        {pending && <Spinner />}
        {pending ? "Criando conta…" : "Criar conta"}
      </Button>
    </form>
  );
}
