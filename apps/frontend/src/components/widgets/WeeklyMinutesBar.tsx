"use client";

import * as React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { BRAND } from "@/lib/brand-colors";
import type { WeeklyMinutesBar as WeeklyBar } from "@/lib/types";
import { formatDayShort, usePrefersReducedMotion } from "@/lib/widget-utils";

import { WidgetSrTable } from "./WidgetSrTable";

// Excepción a los 12 px mínimos: los ejes usan 10 px para que entren las etiquetas.
const PILLAR_P1 = BRAND.orange;

interface TooltipPayload {
  active?: boolean;
  payload?: { payload: { label: string; minutes: number; weekEndLabel: string } }[];
}

function WeeklyTooltip({ active, payload }: TooltipPayload) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="glass-modal px-3 py-2 text-xs">
      <p className="font-semibold text-fg">
        Semana del {p.label} al {p.weekEndLabel}
      </p>
      <p className="text-fg-muted">
        {p.minutes} {p.minutes === 1 ? "bloque" : "bloques"}
      </p>
    </div>
  );
}

/** Tiempo invertido por semana, últimas 12 semanas. C-04. */
export function WeeklyMinutesBar({ data }: { data: WeeklyBar[] }) {
  const reduced = usePrefersReducedMotion();
  const labelId = React.useId();

  const rows = data.map((w) => {
    const end = new Date(`${w.week_start}T00:00:00`);
    end.setDate(end.getDate() + 6);
    return {
      label: formatDayShort(w.week_start),
      weekEndLabel: `${end.getDate()}`,
      minutes: w.minutes,
    };
  });
  const total = data.reduce((s, w) => s + w.minutes, 0);

  return (
    <div role="img" aria-labelledby={labelId}>
      <h3 id={labelId} className="sr-only">
        Bloques completados por semana, últimas 12 semanas. Total {total} bloques.
      </h3>
      <div className="h-40 w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 4, right: 4, bottom: 0, left: -20 }}>
            <CartesianGrid vertical={false} stroke="var(--border-subtle)" />
            <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--text-body)" }} interval={1} />
            <YAxis tick={{ fontSize: 10, fill: "var(--text-body)" }} allowDecimals={false} />
            <Tooltip content={<WeeklyTooltip />} cursor={{ fill: "var(--surface-sunken)" }} />
            <Bar
              dataKey="minutes"
              fill={PILLAR_P1}
              radius={[3, 3, 0, 0]}
              isAnimationActive={!reduced}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <WidgetSrTable
        caption="Bloques por semana"
        columns={["Semana (inicio)", "Bloques"]}
        rows={rows.map((r) => [r.label, r.minutes])}
      />
    </div>
  );
}
