import "server-only";

import type { ActiveStatus, Prisma } from "@/generated/prisma/client";
import { prisma, type Db } from "@/lib/database/prisma";

const modalitySelect = {
  id: true,
  name: true,
  description: true,
  status: true,
  createdAt: true,
  updatedAt: true,
  _count: { select: { services: { where: { status: "ACTIVE" } } } },
} satisfies Prisma.ModalitySelect;

const serviceSelect = {
  id: true,
  name: true,
  description: true,
  format: true,
  durationMinutes: true,
  capacity: true,
  priceCents: true,
  status: true,
  modalityId: true,
  modality: { select: { id: true, name: true, status: true } },
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.ServiceSelect;

const locationSelect = {
  id: true,
  name: true,
  address: true,
  notes: true,
  allowsConcurrentLessons: true,
  status: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.LocationSelect;

export type ModalityRow = Prisma.ModalityGetPayload<{ select: typeof modalitySelect }>;
export type ServiceRow = Prisma.ServiceGetPayload<{ select: typeof serviceSelect }>;
export type LocationRow = Prisma.LocationGetPayload<{ select: typeof locationSelect }>;

// Modalities -----------------------------------------------------------------

export function findModalities(organizationId: string, status?: ActiveStatus) {
  return prisma.modality.findMany({
    where: { organizationId, ...(status ? { status } : {}) },
    orderBy: [{ status: "asc" }, { name: "asc" }],
    select: modalitySelect,
  });
}

export function findModality(organizationId: string, id: string, db: Db = prisma) {
  return db.modality.findFirst({ where: { id, organizationId }, select: modalitySelect });
}

export function findModalityByName(
  organizationId: string,
  normalizedName: string,
  db: Db = prisma,
) {
  return db.modality.findUnique({
    where: { organizationId_normalizedName: { organizationId, normalizedName } },
    select: { id: true },
  });
}

export function insertModality(
  data: {
    organizationId: string;
    name: string;
    normalizedName: string;
    description: string | null;
  },
  db: Db = prisma,
) {
  return db.modality.create({ data, select: modalitySelect });
}

export function updateModalityRow(
  organizationId: string,
  id: string,
  data: Prisma.ModalityUpdateManyMutationInput,
  db: Db = prisma,
) {
  return db.modality.updateMany({ where: { id, organizationId }, data });
}

export async function countModalityActiveUsage(
  organizationId: string,
  modalityId: string,
  db: Db = prisma,
) {
  const row = await db.modality.findFirst({
    where: { id: modalityId, organizationId },
    select: {
      _count: {
        select: {
          services: { where: { status: "ACTIVE" } },
          classes: { where: { status: "ACTIVE" } },
        },
      },
    },
  });
  return row?._count ?? { services: 0, classes: 0 };
}

// Services -------------------------------------------------------------------

export function findServices(
  organizationId: string,
  filter: { status?: ActiveStatus; modalityId?: string },
) {
  return prisma.service.findMany({
    where: {
      organizationId,
      ...(filter.status ? { status: filter.status } : {}),
      ...(filter.modalityId ? { modalityId: filter.modalityId } : {}),
    },
    orderBy: [{ status: "asc" }, { modality: { name: "asc" } }, { name: "asc" }],
    select: serviceSelect,
  });
}

export function findService(organizationId: string, id: string, db: Db = prisma) {
  return db.service.findFirst({ where: { id, organizationId }, select: serviceSelect });
}

export function findServiceByName(
  organizationId: string,
  modalityId: string,
  normalizedName: string,
  db: Db = prisma,
) {
  return db.service.findUnique({
    where: {
      organizationId_modalityId_normalizedName: { organizationId, modalityId, normalizedName },
    },
    select: { id: true },
  });
}

export function insertService(data: Prisma.ServiceUncheckedCreateInput, db: Db = prisma) {
  return db.service.create({ data, select: serviceSelect });
}

export function updateServiceRow(
  organizationId: string,
  id: string,
  data: Prisma.ServiceUncheckedUpdateManyInput,
  db: Db = prisma,
) {
  return db.service.updateMany({ where: { id, organizationId }, data });
}

export async function countServiceUsage(
  organizationId: string,
  serviceId: string,
  db: Db = prisma,
) {
  const row = await db.service.findFirst({
    where: { id: serviceId, organizationId },
    select: {
      _count: {
        select: { classes: true, lessons: true },
      },
    },
  });
  const activeClasses = await db.service.findFirst({
    where: { id: serviceId, organizationId },
    select: { _count: { select: { classes: { where: { status: "ACTIVE" } } } } },
  });
  return {
    classes: row?._count.classes ?? 0,
    lessons: row?._count.lessons ?? 0,
    activeClasses: activeClasses?._count.classes ?? 0,
  };
}

// Locations ------------------------------------------------------------------

export function findLocations(organizationId: string, status?: ActiveStatus) {
  return prisma.location.findMany({
    where: { organizationId, ...(status ? { status } : {}) },
    orderBy: [{ status: "asc" }, { name: "asc" }],
    select: locationSelect,
  });
}

export function findLocation(organizationId: string, id: string, db: Db = prisma) {
  return db.location.findFirst({ where: { id, organizationId }, select: locationSelect });
}

export function findLocationByName(
  organizationId: string,
  normalizedName: string,
  db: Db = prisma,
) {
  return db.location.findUnique({
    where: { organizationId_normalizedName: { organizationId, normalizedName } },
    select: { id: true },
  });
}

export function insertLocation(data: Prisma.LocationUncheckedCreateInput, db: Db = prisma) {
  return db.location.create({ data, select: locationSelect });
}

export function updateLocationRow(
  organizationId: string,
  id: string,
  data: Prisma.LocationUncheckedUpdateManyInput,
  db: Db = prisma,
) {
  return db.location.updateMany({ where: { id, organizationId }, data });
}

export async function countLocationActiveClasses(
  organizationId: string,
  locationId: string,
  db: Db = prisma,
) {
  const row = await db.location.findFirst({
    where: { id: locationId, organizationId },
    select: { _count: { select: { classes: { where: { status: "ACTIVE" } } } } },
  });
  return row?._count.classes ?? 0;
}
