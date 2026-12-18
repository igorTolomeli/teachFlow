"use server";

import {
  createLocation,
  createModality,
  createService,
  setLocationStatus,
  setModalityStatus,
  setServiceStatus,
  updateLocation,
  updateModality,
  updateService,
} from "@/modules/catalog/catalog.service";

import type { FormState } from "../_lib/form-state";
import { runAction } from "../_lib/run-action";

type Status = "ACTIVE" | "INACTIVE";

export async function saveModalityAction(
  id: string | null,
  _previous: FormState,
  formData: FormData,
) {
  return runAction(
    "saveModality",
    formData,
    (context, values) =>
      id ? updateModality(context, id, values) : createModality(context, values),
    { message: id ? "Modalidade atualizada." : "Modalidade criada." },
  );
}

export async function setModalityStatusAction(id: string, status: Status) {
  return runAction("setModalityStatus", null, (context) => setModalityStatus(context, id, status), {
    message: status === "ACTIVE" ? "Modalidade reativada." : "Modalidade desativada.",
  });
}

export async function saveServiceAction(
  id: string | null,
  _previous: FormState,
  formData: FormData,
) {
  return runAction(
    "saveService",
    formData,
    (context, values) => (id ? updateService(context, id, values) : createService(context, values)),
    { message: id ? "Serviço atualizado." : "Serviço criado." },
  );
}

export async function setServiceStatusAction(id: string, status: Status) {
  return runAction("setServiceStatus", null, (context) => setServiceStatus(context, id, status), {
    message: status === "ACTIVE" ? "Serviço reativado." : "Serviço desativado.",
  });
}

export async function saveLocationAction(
  id: string | null,
  _previous: FormState,
  formData: FormData,
) {
  return runAction(
    "saveLocation",
    formData,
    (context, values) =>
      id ? updateLocation(context, id, values) : createLocation(context, values),
    { message: id ? "Local atualizado." : "Local criado." },
  );
}

export async function setLocationStatusAction(id: string, status: Status) {
  return runAction("setLocationStatus", null, (context) => setLocationStatus(context, id, status), {
    message: status === "ACTIVE" ? "Local reativado." : "Local desativado.",
  });
}
