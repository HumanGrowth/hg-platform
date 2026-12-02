"use client";

import * as React from "react";
import { Cell, Pie, PieChart, ResponsiveContainer } from "recharts";

import { BRAND, DIMENSION_HEX, type DimensionPathCode } from "@/lib/brand-colors";
import type { Enrollment } from "@/lib/types";
import { usePrefersReducedMotion } from "@/lib/widget-utils";

import { WidgetSrTable } from "./WidgetSrTable";

const REMAINING = BRAND.linen;

function Ring({ code, pct }: { code: DimensionPathCode; pct: number }) {
  const reduced = usePrefersReducedMotion();
  const data = [
    { name: "done", value: pct },
    { name: "rest", value: 100 - pct },
  ];
  return (
    <div className="flex flex-col items-center gap-1">
      <div className="relative h-20 w-20" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              innerRadius={26}
              outerRadius={36}
              startAngle={90}
              endAngle={-270}
              stroke="none"
              isAnimationActive={!reduced}
            >
              <Cell fill={DIMENSION_HEX[code]} />
              <Cell fill={REMAINING} />
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <span className="absolute inset-0 flex items-center justify-center font-sans tabular-nums text-sm font-semibold text-fg">
          {pct}%
        </span>
      </div>
      <span className="font-sans tabular-nums text-xs text-fg-muted">{code}</span>
    </div>
  );
}

/** Donuts pequeños de completion por path activo. C-06. */
export function ProgressRingsByPath({
  enrollments,
  dimensionCompletionRates,
}: {
  enrollments: Enrollment[];
  dimensionCompletionRates: Record<string, number>;
}) {
  const labelId = React.useId();
  const active = enrollments.filter((e) => e.is_active);
  const rings = active.map((e) => ({
    code: e.career_path_code as DimensionPathCode,
    pct: Math.round((dimensionCompletionRates[e.career_path_code] ?? 0) * 100),
  }));

  if (rings.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-fg-muted">
        Todavía no tenés paths asignados.
      </p>
    );
  }

  return (
    <div role="img" aria-labelledby={labelId}>
      <h3 id={labelId} className="sr-only">
        Progreso de completion por path activo.
      </h3>
      <div className="flex flex-wrap gap-4" aria-hidden>
        {rings.map((r) => (
          <Ring key={r.code} code={r.code} pct={r.pct} />
        ))}
      </div>
      <WidgetSrTable
        caption="Completion por path activo"
        columns={["Dimensión", "Completion %"]}
        rows={rings.map((r) => [r.code, `${r.pct}%`])}
      />
    </div>
  );
}
