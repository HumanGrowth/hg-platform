"use client";

import * as React from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";

import { BRAND } from "@/lib/brand-colors";
import type { MonthlyWatchPoint } from "@/lib/types";
import { formatMonthShort, usePrefersReducedMotion } from "@/lib/widget-utils";

import { WidgetSrTable } from "./WidgetSrTable";

// Excepción a los 12 px mínimos: los ejes usan 10 px para que entren las etiquetas.
const GOLD = BRAND.gold;

interface TooltipProps {
  active?: boolean;
  payload?: { payload: { label: string; blocks: number; perUser: number } }[];
}

function WatchTooltip({ active, payload }: TooltipProps) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="glass-modal px-3 py-2 text-xs">
      <p className="font-semibold text-fg">{p.label}</p>
      <p className="text-fg-muted">
        {p.blocks} {p.blocks === 1 ? "bloque" : "bloques"}
      </p>
      {p.perUser > 0 && <p className="text-fg-muted">{p.perUser} por persona activa</p>}
    </div>
  );
}

/** Bloques completados por mes, 12 meses. R-08. */
export function MonthlyWatchBar({ data }: { data: MonthlyWatchPoint[] }) {
  const reduced = usePrefersReducedMotion();
  const labelId = React.useId();
  // El campo `minutes` del wire ahora transporta "bloques completados".
  const rows = data.map((p) => ({
    label: formatMonthShort(p.month),
    blocks: p.minutes,
    perUser: p.per_active_user,
  }));
  const total = data.reduce((s, p) => s + p.minutes, 0);

  return (
    <div role="img" aria-labelledby={labelId}>
      <h3 id={labelId} className="sr-only">
        Bloques completados por mes, últimos 12 meses. Total {total} bloques.
      </h3>
      <div className="h-40 w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={rows} margin={{ top: 4, right: 8, bottom: 0, left: -20 }}>
            <CartesianGrid vertical={false} stroke="var(--border-subtle)" />
            <XAxis dataKey="label" tick={{ fontSize: 10, fill: "var(--text-body)" }} interval={1} />
            <YAxis tick={{ fontSize: 10, fill: "var(--text-body)" }} allowDecimals={false} />
            <Tooltip content={<WatchTooltip />} cursor={{ fill: "var(--surface-sunken)" }} />
            <Bar dataKey="blocks" fill={GOLD} radius={[3, 3, 0, 0]} isAnimationActive={!reduced} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <WidgetSrTable
        caption="Bloques completados por mes"
        columns={["Mes", "Bloques", "Por persona activa"]}
        rows={rows.map((r) => [r.label, r.blocks, r.perUser])}
      />
    </div>
  );
}
