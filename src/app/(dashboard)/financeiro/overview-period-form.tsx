"use client";

import { useState } from "react";
import Form from "next/form";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { OVERVIEW_PERIOD_LABELS } from "@/modules/financial/financial.labels";
import { OVERVIEW_PERIODS, type OverviewPeriod } from "@/modules/financial/financial.schemas";

export function OverviewPeriodForm({
  preset,
  from,
  to,
  hiddenFields,
}: {
  preset: OverviewPeriod;
  from: string;
  to: string;
  hiddenFields: Record<string, string>;
}) {
  const [selected, setSelected] = useState<OverviewPeriod>(preset);

  return (
    <Form action="" className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
      {Object.entries(hiddenFields).map(([name, value]) =>
        value ? <input key={name} type="hidden" name={name} value={value} /> : null,
      )}
      <div className="sm:w-56">
        <label htmlFor="periodo" className="mb-1 block text-caption text-muted-foreground">
          Período dos indicadores
        </label>
        <NativeSelect
          id="periodo"
          name="periodo"
          value={selected}
          onChange={(event) => setSelected(event.target.value as OverviewPeriod)}
        >
          {OVERVIEW_PERIODS.map((value) => (
            <NativeSelectOption key={value} value={value}>
              {OVERVIEW_PERIOD_LABELS[value]}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      </div>
      {selected === "custom" && (
        <>
          <div>
            <label htmlFor="inicio" className="mb-1 block text-caption text-muted-foreground">
              De
            </label>
            <Input id="inicio" name="inicio" type="date" defaultValue={from} />
          </div>
          <div>
            <label htmlFor="fim" className="mb-1 block text-caption text-muted-foreground">
              Até
            </label>
            <Input id="fim" name="fim" type="date" defaultValue={to} />
          </div>
        </>
      )}
      <Button type="submit" variant="secondary">
        Atualizar indicadores
      </Button>
    </Form>
  );
}
