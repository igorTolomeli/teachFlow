"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";

import { formatCents } from "@/lib/money";

const COLORS = {
  received: "var(--success)",
  remaining: "var(--warning)",
};

export function CompositionChart({
  receivedCents,
  remainingCents,
}: {
  receivedCents: number;
  remainingCents: number;
}) {
  const data = [
    { name: "Recebido", value: receivedCents, color: COLORS.received },
    { name: "Falta receber", value: remainingCents, color: COLORS.remaining },
  ];
  const total = receivedCents + remainingCents;

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className="h-56 w-full min-w-0 sm:w-56">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="62%"
              outerRadius="88%"
              paddingAngle={total > 0 ? 2 : 0}
              isAnimationActive={false}
            >
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value) => formatCents(Number(value ?? 0))}
              contentStyle={{
                borderRadius: 8,
                borderColor: "var(--border)",
                background: "var(--card)",
              }}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
      <ul className="flex min-w-0 flex-1 flex-col gap-2">
        {data.map((entry) => (
          <li key={entry.name} className="flex items-center justify-between gap-3 text-sm">
            <span className="flex items-center gap-2 font-bold">
              <span
                className="size-2.5 rounded-full"
                style={{ background: entry.color }}
                aria-hidden="true"
              />
              {entry.name}
            </span>
            <span className="tabular-nums">{formatCents(entry.value)}</span>
          </li>
        ))}
        <li className="flex items-center justify-between gap-3 border-t border-border pt-2 text-sm">
          <span className="font-bold">Total</span>
          <span className="tabular-nums">{formatCents(total)}</span>
        </li>
      </ul>
    </div>
  );
}
