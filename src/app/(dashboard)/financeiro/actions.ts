"use server";

import { chargePath } from "@/lib/routes";
import {
  cancelCharge,
  createCharge,
  recordPayment,
  voidPayment,
} from "@/modules/financial/financial.service";

import type { FormState } from "../_lib/form-state";
import { runAction } from "../_lib/run-action";

export async function createChargeAction(_previous: FormState, formData: FormData) {
  return runAction("createCharge", formData, (context, values) => createCharge(context, values), {
    message: "Cobrança criada.",
    redirectTo: (charge) => chargePath(charge.id),
  });
}

export async function recordPaymentAction(
  chargeId: string,
  _previous: FormState,
  formData: FormData,
) {
  return runAction(
    "recordPayment",
    formData,
    (context, values) => recordPayment(context, chargeId, values),
    { message: "Pagamento registrado." },
  );
}

export async function cancelChargeAction(
  chargeId: string,
  _previous: FormState,
  formData: FormData,
) {
  return runAction(
    "cancelCharge",
    formData,
    (context, values) => cancelCharge(context, chargeId, { reason: values.reason }),
    { message: "Cobrança cancelada." },
  );
}

export async function voidPaymentAction(
  paymentId: string,
  _previous: FormState,
  formData: FormData,
) {
  return runAction(
    "voidPayment",
    formData,
    (context, values) => voidPayment(context, paymentId, { reason: values.reason }),
    { message: "Pagamento estornado." },
  );
}
