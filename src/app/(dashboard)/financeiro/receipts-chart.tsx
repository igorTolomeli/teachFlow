"use client";

import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { formatCents } from "@/lib/money";

type MonthlyReceipt = { month: string; receivedCents: number };

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function monthLabel(month: string) {
  const [year, value] = month.split("-");
  return `${MONTHS[Number(value) - 1]}/${year.slice(2)}`;
}

function useNarrowChart() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const media = window.matchMedia("(max-width: 640px)");
    const update = () => setNarrow(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  return narrow;
}

export function ReceiptsChart({ data }: { data: MonthlyReceipt[] }) {
  const narrow = useNarrowChart();
  const chartData = data.map((item) => ({
    ...item,
    label: monthLabel(item.month),
  }));

  return (
    <div className="h-64 w-full min-w-0">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 8 }}>
          <CartesianGrid stroke="var(--border)" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: "var(--muted-foreground)", fontSize: 11 }}
            tickLine={false}
            axisLine={{ stroke: "var(--border)" }}
            interval={narrow ? 1 : 0}
          />
          <YAxis
            tick={{ fill: "var(--muted-foreground)", fontSize: 12 }}
            tickLine={false}
            axisLine={false}
            width={72}
            tickFormatter={(value: number) => formatCents(value)}
          />
          <Tooltip
            cursor={{ fill: "var(--muted)" }}
            formatter={(value) => [formatCents(Number(value ?? 0)), "Recebido"]}
            labelFormatter={(label) => String(label)}
            contentStyle={{
              borderRadius: 8,
              borderColor: "var(--border)",
              background: "var(--card)",
            }}
          />
          <Bar
            dataKey="receivedCents"
            name="Recebido"
            fill="var(--secondary)"
            radius={[6, 6, 0, 0]}
            isAnimationActive={false}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
