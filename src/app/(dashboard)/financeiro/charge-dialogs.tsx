"use client";

import { ActionDialog } from "@/components/shared/action-dialog";
import { SelectField, TextAreaField, TextField } from "@/components/shared/form-fields";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/lib/forms";
import { PAYMENT_METHOD_LABELS } from "@/modules/financial/financial.labels";
import { PAYMENT_METHODS } from "@/modules/financial/financial.schemas";

type Action = (previous: FormState, formData: FormData) => Promise<FormState>;

const METHOD_OPTIONS = PAYMENT_METHODS.map((value) => ({
  value,
  label: PAYMENT_METHOD_LABELS[value],
}));

export function RecordPaymentDialog({
  action,
  remainingLabel,
  defaultAmount,
  defaultPaidOn,
}: {
  action: Action;
  remainingLabel: string;
  defaultAmount: string;
  defaultPaidOn: string;
}) {
  return (
    <ActionDialog
      trigger={<Button>Registrar pagamento</Button>}
      title="Registrar pagamento"
      description={`Saldo restante: ${remainingLabel}. Pagamentos parciais são permitidos.`}
      submitLabel="Registrar pagamento"
      action={action}
      wide
    >
      {(state) => (
        <>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="Valor (R$)"
              name="amount"
              inputMode="decimal"
              idPrefix="payment"
              defaultValue={state.values?.amount ?? defaultAmount}
              error={state.fieldErrors?.amount}
            />
            <TextField
              label="Data"
              name="paidOn"
              type="date"
              idPrefix="payment"
              defaultValue={state.values?.paidOn ?? defaultPaidOn}
              error={state.fieldErrors?.paidOn}
            />
          </div>
          <SelectField
            label="Forma de pagamento"
            name="method"
            idPrefix="payment"
            placeholder="Selecione"
            options={METHOD_OPTIONS}
            defaultValue={state.values?.method ?? ""}
            error={state.fieldErrors?.method}
          />
          <TextAreaField
            label="Observação (opcional)"
            name="notes"
            idPrefix="payment"
            maxLength={1000}
            defaultValue={state.values?.notes ?? ""}
            error={state.fieldErrors?.notes}
          />
        </>
      )}
    </ActionDialog>
  );
}

export function CancelChargeDialog({ action }: { action: Action }) {
  return (
    <ActionDialog
      trigger={<Button variant="ghost">Cancelar cobrança</Button>}
      title="Cancelar cobrança?"
      description="A cobrança fica no histórico como cancelada. Pagamentos já registrados são mantidos."
      submitLabel="Cancelar cobrança"
      submitVariant="destructive"
      action={action}
    >
      {(state) => (
        <TextField
          label="Motivo (opcional)"
          name="reason"
          idPrefix="cancel-charge"
          maxLength={300}
          defaultValue={state.values?.reason ?? ""}
          error={state.fieldErrors?.reason}
        />
      )}
    </ActionDialog>
  );
}

export function VoidPaymentDialog({
  action,
  amountLabel,
}: {
  action: Action;
  amountLabel: string;
}) {
  return (
    <ActionDialog
      trigger={
        <Button variant="ghost" size="sm">
          Estornar
        </Button>
      }
      title="Estornar pagamento?"
      description={`O pagamento de ${amountLabel} deixa de contar no saldo. O histórico e o responsável pelo estorno são preservados.`}
      submitLabel="Estornar pagamento"
      submitVariant="destructive"
      action={action}
    >
      {(state) => (
        <TextField
          label="Motivo"
          name="reason"
          idPrefix="void-payment"
          maxLength={300}
          defaultValue={state.values?.reason ?? ""}
          error={state.fieldErrors?.reason}
        />
      )}
    </ActionDialog>
  );
}
