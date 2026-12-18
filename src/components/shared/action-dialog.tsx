"use client";

import { useActionState, useState } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/shared/form-alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import type { FormState as ActionFormState } from "@/lib/forms";

type Action = (previous: ActionFormState, formData: FormData) => Promise<ActionFormState>;

/** Success toast; warnings (e.g. skipped lessons) stay visible longer. */
export function notifySuccess(result: ActionFormState) {
  if (!result.message) return;
  if (result.details?.length) {
    toast.warning(result.message, { description: result.details.join("\n"), duration: 12_000 });
  } else {
    toast.success(result.message);
  }
}

/**
 * Dialog with a form bound to a server action: used for quick edits and for
 * confirming destructive actions. Closes and shows a toast on success.
 */
export function ActionDialog({
  trigger,
  title,
  description,
  submitLabel,
  submitVariant = "default",
  action,
  children,
  wide = false,
}: {
  trigger: React.ReactNode;
  title: string;
  description?: string;
  submitLabel: string;
  submitVariant?: "default" | "secondary" | "destructive";
  action: Action;
  children?: React.ReactNode | ((state: ActionFormState) => React.ReactNode);
  wide?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [session, setSession] = useState(0);

  function onOpenChange(next: boolean) {
    if (next) setSession((value) => value + 1);
    setOpen(next);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className={wide ? "sm:max-w-lg" : undefined}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <ActionDialogForm
          key={session}
          action={action}
          submitLabel={submitLabel}
          submitVariant={submitVariant}
          onSuccess={(result) => {
            setOpen(false);
            notifySuccess(result);
          }}
        >
          {children}
        </ActionDialogForm>
      </DialogContent>
    </Dialog>
  );
}

function ActionDialogForm({
  action,
  submitLabel,
  submitVariant,
  onSuccess,
  children,
}: {
  action: Action;
  submitLabel: string;
  submitVariant: "default" | "secondary" | "destructive";
  onSuccess: (result: ActionFormState) => void;
  children?: React.ReactNode | ((state: ActionFormState) => React.ReactNode);
}) {
  const [state, formAction, pending] = useActionState<ActionFormState, FormData>(
    async (previous, formData) => {
      const result = await action(previous, formData);
      if (result.ok) onSuccess(result);
      return result;
    },
    {},
  );

  return (
    <form action={formAction} noValidate className="flex flex-col gap-5">
      <FormAlert message={state.ok ? undefined : state.message} />
      {typeof children === "function" ? children(state) : children}
      <DialogFooter>
        <DialogClose asChild>
          <Button type="button" variant="outline" disabled={pending}>
            Cancelar
          </Button>
        </DialogClose>
        <Button type="submit" variant={submitVariant} disabled={pending}>
          {pending && <Spinner />}
          {submitLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}
