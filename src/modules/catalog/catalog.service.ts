import "server-only";

import type { ActiveStatus, ServiceFormat } from "@/generated/prisma/client";
import { isUniqueViolation } from "@/lib/database/errors";
import { prisma, type Db } from "@/lib/database/prisma";
import { ConflictError, NotFoundError, ValidationError } from "@/lib/errors";
import { normalizeName } from "@/lib/text";
import { isUuid, parseInput } from "@/lib/validation";
import type { OrganizationContext } from "@/modules/organizations/organization.service";

import {
  countLocationActiveClasses,
  countModalityActiveUsage,
  countServiceUsage,
  findLocation,
  findLocationByName,
  findLocations,
  findModalities,
  findModality,
  findModalityByName,
  findService,
  findServiceByName,
  findServices,
  insertLocation,
  insertModality,
  insertService,
  updateLocationRow,
  updateModalityRow,
  updateServiceRow,
  type LocationRow,
  type ModalityRow,
  type ServiceRow,
} from "./catalog.repository";
import {
  activeStatusSchema,
  locationInputSchema,
  modalityInputSchema,
  serviceInputSchema,
} from "./catalog.schemas";

export type Modality = Omit<ModalityRow, "_count"> & { activeServices: number };
export type Service = ServiceRow;
export type Location = LocationRow;

function orgId(context: OrganizationContext) {
  return context.organization.id;
}

function duplicateName(message: string): ValidationError {
  return new ValidationError(message, { name: [message] });
}

function toModality({ _count, ...row }: ModalityRow): Modality {
  return { ...row, activeServices: _count.services };
}

// Modalities -----------------------------------------------------------------

export async function listModalities(
  context: OrganizationContext,
  filter: { status?: ActiveStatus } = {},
): Promise<Modality[]> {
  return (await findModalities(orgId(context), filter.status)).map(toModality);
}

export async function getModality(
  context: OrganizationContext,
  id: string,
  db: Db = prisma,
): Promise<Modality> {
  const row = isUuid(id) ? await findModality(orgId(context), id, db) : null;
  if (!row) throw new NotFoundError("Modalidade não encontrada.");
  return toModality(row);
}

const DUPLICATE_MODALITY = "Já existe uma modalidade com esse nome.";

export async function createModality(
  context: OrganizationContext,
  input: unknown,
  db: Db = prisma,
) {
  const data = parseInput(modalityInputSchema, input, "Revise os dados da modalidade.");
  const normalizedName = normalizeName(data.name);
  if (await findModalityByName(orgId(context), normalizedName, db)) {
    throw duplicateName(DUPLICATE_MODALITY);
  }
  try {
    const row = await insertModality(
      { organizationId: orgId(context), normalizedName, ...data },
      db,
    );
    return toModality(row);
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName(DUPLICATE_MODALITY);
    throw error;
  }
}

export async function updateModality(context: OrganizationContext, id: string, input: unknown) {
  await getModality(context, id);
  const data = parseInput(modalityInputSchema, input, "Revise os dados da modalidade.");
  const normalizedName = normalizeName(data.name);
  const sameName = await findModalityByName(orgId(context), normalizedName);
  if (sameName && sameName.id !== id) throw duplicateName(DUPLICATE_MODALITY);
  try {
    await updateModalityRow(orgId(context), id, { ...data, normalizedName });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName(DUPLICATE_MODALITY);
    throw error;
  }
  return getModality(context, id);
}

export async function setModalityStatus(context: OrganizationContext, id: string, status: unknown) {
  const next = parseInput(activeStatusSchema, status);
  await getModality(context, id);
  if (next === "INACTIVE") {
    const usage = await countModalityActiveUsage(orgId(context), id);
    if (usage.services > 0 || usage.classes > 0) {
      throw new ConflictError(
        "MODALITY_IN_USE",
        "Desative antes os serviços e turmas ativos desta modalidade.",
      );
    }
  }
  await updateModalityRow(orgId(context), id, { status: next });
  return getModality(context, id);
}

// Services -------------------------------------------------------------------

export async function listServices(
  context: OrganizationContext,
  filter: { status?: ActiveStatus; modalityId?: string } = {},
): Promise<Service[]> {
  if (filter.modalityId && !isUuid(filter.modalityId)) return [];
  return findServices(orgId(context), filter);
}

export async function getService(
  context: OrganizationContext,
  id: string,
  db: Db = prisma,
): Promise<Service> {
  const row = isUuid(id) ? await findService(orgId(context), id, db) : null;
  if (!row) throw new NotFoundError("Serviço não encontrado.");
  return row;
}

const DUPLICATE_SERVICE = "Já existe um serviço com esse nome nesta modalidade.";

async function requireActiveModality(
  context: OrganizationContext,
  modalityId: string,
  db: Db = prisma,
) {
  const modality = await findModality(orgId(context), modalityId, db);
  if (!modality || modality.status !== "ACTIVE") {
    throw new ValidationError("Modalidade inválida.", {
      modalityId: ["Selecione uma modalidade ativa."],
    });
  }
  return modality;
}

export async function createService(context: OrganizationContext, input: unknown, db: Db = prisma) {
  const data = parseInput(serviceInputSchema, input, "Revise os dados do serviço.");
  await requireActiveModality(context, data.modalityId, db);
  const normalizedName = normalizeName(data.name);
  if (await findServiceByName(orgId(context), data.modalityId, normalizedName, db)) {
    throw duplicateName(DUPLICATE_SERVICE);
  }
  try {
    return await insertService(
      {
        organizationId: orgId(context),
        modalityId: data.modalityId,
        name: data.name,
        normalizedName,
        description: data.description,
        format: data.format,
        durationMinutes: data.durationMinutes,
        capacity: data.capacity,
        priceCents: data.price,
      },
      db,
    );
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName(DUPLICATE_SERVICE);
    throw error;
  }
}

/**
 * Price, duration, capacity and description apply only to future lessons and
 * classes. Modality and format are part of the history: they cannot change
 * once the service has classes or lessons.
 */
export async function updateService(context: OrganizationContext, id: string, input: unknown) {
  const current = await getService(context, id);
  const data = parseInput(serviceInputSchema, input, "Revise os dados do serviço.");

  const changesIdentity = data.modalityId !== current.modalityId || data.format !== current.format;
  if (changesIdentity) {
    const usage = await countServiceUsage(orgId(context), id);
    if (usage.classes > 0 || usage.lessons > 0) {
      throw new ConflictError(
        "SERVICE_IN_USE",
        "Este serviço já tem turmas ou aulas: a modalidade e o formato não podem mudar. Crie um novo serviço.",
      );
    }
  }
  if (data.modalityId !== current.modalityId) {
    await requireActiveModality(context, data.modalityId);
  }

  const normalizedName = normalizeName(data.name);
  const sameName = await findServiceByName(orgId(context), data.modalityId, normalizedName);
  if (sameName && sameName.id !== id) throw duplicateName(DUPLICATE_SERVICE);

  try {
    await updateServiceRow(orgId(context), id, {
      modalityId: data.modalityId,
      name: data.name,
      normalizedName,
      description: data.description,
      format: data.format,
      durationMinutes: data.durationMinutes,
      capacity: data.capacity,
      priceCents: data.price,
    });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName(DUPLICATE_SERVICE);
    throw error;
  }
  return getService(context, id);
}

export async function setServiceStatus(context: OrganizationContext, id: string, status: unknown) {
  const next = parseInput(activeStatusSchema, status);
  const current = await getService(context, id);
  if (next === "INACTIVE") {
    const usage = await countServiceUsage(orgId(context), id);
    if (usage.activeClasses > 0) {
      throw new ConflictError(
        "SERVICE_IN_USE",
        "Este serviço é usado por turmas ativas. Desative ou encerre as turmas antes.",
      );
    }
  } else if (current.modality.status !== "ACTIVE") {
    throw new ConflictError(
      "MODALITY_INACTIVE",
      "Reative a modalidade antes de reativar o serviço.",
    );
  }
  await updateServiceRow(orgId(context), id, { status: next });
  return getService(context, id);
}

// Locations ------------------------------------------------------------------

export async function listLocations(
  context: OrganizationContext,
  filter: { status?: ActiveStatus } = {},
): Promise<Location[]> {
  return findLocations(orgId(context), filter.status);
}

export async function getLocation(context: OrganizationContext, id: string): Promise<Location> {
  const row = isUuid(id) ? await findLocation(orgId(context), id) : null;
  if (!row) throw new NotFoundError("Local não encontrado.");
  return row;
}

const DUPLICATE_LOCATION = "Já existe um local com esse nome.";

export async function createLocation(
  context: OrganizationContext,
  input: unknown,
  db: Db = prisma,
) {
  const data = parseInput(locationInputSchema, input, "Revise os dados do local.");
  const normalizedName = normalizeName(data.name);
  if (await findLocationByName(orgId(context), normalizedName, db)) {
    throw duplicateName(DUPLICATE_LOCATION);
  }
  try {
    return await insertLocation({ organizationId: orgId(context), normalizedName, ...data }, db);
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName(DUPLICATE_LOCATION);
    throw error;
  }
}

export async function updateLocation(context: OrganizationContext, id: string, input: unknown) {
  await getLocation(context, id);
  const data = parseInput(locationInputSchema, input, "Revise os dados do local.");
  const normalizedName = normalizeName(data.name);
  const sameName = await findLocationByName(orgId(context), normalizedName);
  if (sameName && sameName.id !== id) throw duplicateName(DUPLICATE_LOCATION);
  try {
    await updateLocationRow(orgId(context), id, { ...data, normalizedName });
  } catch (error) {
    if (isUniqueViolation(error)) throw duplicateName(DUPLICATE_LOCATION);
    throw error;
  }
  return getLocation(context, id);
}

export async function setLocationStatus(context: OrganizationContext, id: string, status: unknown) {
  const next = parseInput(activeStatusSchema, status);
  await getLocation(context, id);
  if (next === "INACTIVE" && (await countLocationActiveClasses(orgId(context), id)) > 0) {
    throw new ConflictError(
      "LOCATION_IN_USE",
      "Este local é usado por turmas ativas. Desative ou encerre as turmas antes.",
    );
  }
  await updateLocationRow(orgId(context), id, { status: next });
  return getLocation(context, id);
}

// Lookups for scheduling (classes and lessons modules) ------------------------

export type BookableService = {
  id: string;
  name: string;
  format: ServiceFormat;
  capacity: number;
  durationMinutes: number;
  modalityId: string;
  modalityName: string;
};

export type BookableLocation = { id: string; name: string; allowsConcurrentLessons: boolean };

/**
 * Service usable for new classes and lessons: active, with an active modality,
 * in the caller's organization. `allowInactiveId` keeps the current service of
 * an existing record valid even after it was deactivated.
 */
export async function requireBookableService(
  context: OrganizationContext,
  serviceId: string,
  options: { db?: Db; allowInactiveId?: string | null } = {},
): Promise<BookableService> {
  const row = isUuid(serviceId)
    ? await findService(orgId(context), serviceId, options.db ?? prisma)
    : null;
  const usable =
    row &&
    ((row.status === "ACTIVE" && row.modality.status === "ACTIVE") ||
      row.id === options.allowInactiveId);
  if (!row || !usable) {
    throw new ValidationError("Serviço inválido.", { serviceId: ["Selecione um serviço ativo."] });
  }
  return {
    id: row.id,
    name: row.name,
    format: row.format,
    capacity: row.capacity,
    durationMinutes: row.durationMinutes,
    modalityId: row.modalityId,
    modalityName: row.modality.name,
  };
}

export async function requireBookableLocation(
  context: OrganizationContext,
  locationId: string,
  options: { db?: Db; allowInactiveId?: string | null } = {},
): Promise<BookableLocation> {
  const row = isUuid(locationId)
    ? await findLocation(orgId(context), locationId, options.db ?? prisma)
    : null;
  if (!row || (row.status !== "ACTIVE" && row.id !== options.allowInactiveId)) {
    throw new ValidationError("Local inválido.", { locationId: ["Selecione um local ativo."] });
  }
  return { id: row.id, name: row.name, allowsConcurrentLessons: row.allowsConcurrentLessons };
}
