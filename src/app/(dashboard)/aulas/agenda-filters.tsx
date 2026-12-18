"use client";

import { ListFilterIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { routes } from "@/lib/routes";
import { LESSON_STATUS_LABELS } from "@/modules/lessons/lesson.labels";
import { LESSON_STATUSES } from "@/modules/lessons/lesson.schemas";

type Option = { id: string; name: string };

function FilterFields({
  idSuffix,
  modalityId,
  locationId,
  status,
  modalities,
  locations,
  inline = false,
}: {
  idSuffix: string;
  modalityId: string;
  locationId: string;
  status: string;
  modalities: Option[];
  locations: Option[];
  inline?: boolean;
}) {
  const modalityField = `modalidade-${idSuffix}`;
  const locationField = `local-${idSuffix}`;
  const statusField = `status-${idSuffix}`;
  return (
    <>
      <label htmlFor={modalityField} className={inline ? "sr-only" : "text-sm font-bold"}>
        Modalidade
      </label>
      <NativeSelect
        id={modalityField}
        name="modalidade"
        defaultValue={modalityId}
        className={inline ? "w-44" : undefined}
      >
        <NativeSelectOption value="">Todas as modalidades</NativeSelectOption>
        {modalities.map((modality) => (
          <NativeSelectOption key={modality.id} value={modality.id}>
            {modality.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <label htmlFor={locationField} className={inline ? "sr-only" : "text-sm font-bold"}>
        Local
      </label>
      <NativeSelect
        id={locationField}
        name="local"
        defaultValue={locationId}
        className={inline ? "w-44" : undefined}
      >
        <NativeSelectOption value="">Todos os locais</NativeSelectOption>
        {locations.map((location) => (
          <NativeSelectOption key={location.id} value={location.id}>
            {location.name}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      <label htmlFor={statusField} className={inline ? "sr-only" : "text-sm font-bold"}>
        Status
      </label>
      <NativeSelect
        id={statusField}
        name="status"
        defaultValue={status}
        className={inline ? "w-40" : undefined}
      >
        <NativeSelectOption value="">Todos os status</NativeSelectOption>
        {LESSON_STATUSES.map((item) => (
          <NativeSelectOption key={item} value={item}>
            {LESSON_STATUS_LABELS[item]}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </>
  );
}

export function AgendaInlineFilters({
  view,
  date,
  modalityId,
  locationId,
  status,
  modalities,
  locations,
}: {
  view: string;
  date: string;
  modalityId: string;
  locationId: string;
  status: string;
  modalities: Option[];
  locations: Option[];
}) {
  const active = Boolean(modalityId || locationId || status);
  const clearHref = `${routes.lessons}?view=${view}&data=${date}`;
  return (
    <form
      action={routes.lessons}
      method="get"
      className="hidden flex-wrap items-center gap-2 lg:flex"
    >
      <input type="hidden" name="view" value={view} />
      <input type="hidden" name="data" value={date} />
      <FilterFields
        idSuffix="barra"
        modalityId={modalityId}
        locationId={locationId}
        status={status}
        modalities={modalities}
        locations={locations}
        inline
      />
      <Button type="submit" variant="secondary" size="sm">
        Filtrar
      </Button>
      {active && (
        <Button variant="ghost" size="sm" asChild>
          <Link href={clearHref}>Limpar</Link>
        </Button>
      )}
    </form>
  );
}

export function AgendaFilters({
  view,
  date,
  modalityId,
  locationId,
  status,
  modalities,
  locations,
}: {
  view: string;
  date: string;
  modalityId: string;
  locationId: string;
  status: string;
  modalities: Option[];
  locations: Option[];
}) {
  const [open, setOpen] = useState(false);
  const activeCount = [modalityId, locationId, status].filter(Boolean).length;
  const clearHref = `${routes.lessons}?view=${view}&data=${date}`;

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant="outline" size="sm" className="relative">
          <ListFilterIcon />
          Filtros
          {activeCount > 0 && (
            <Badge variant="brand" className="h-5 min-w-5 justify-center px-1.5">
              {activeCount}
            </Badge>
          )}
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Filtros</DialogTitle>
          <DialogDescription>Modalidade, local e status da agenda.</DialogDescription>
        </DialogHeader>
        <form action={routes.lessons} method="get" className="flex flex-col gap-3">
          <input type="hidden" name="view" value={view} />
          <input type="hidden" name="data" value={date} />
          <FilterFields
            idSuffix="painel"
            modalityId={modalityId}
            locationId={locationId}
            status={status}
            modalities={modalities}
            locations={locations}
          />
          <DialogFooter>
            {activeCount > 0 && (
              <Button variant="ghost" asChild>
                <Link href={clearHref}>Limpar</Link>
              </Button>
            )}
            <Button type="submit">Filtrar</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
