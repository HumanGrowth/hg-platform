"use client";

import * as React from "react";

import { getCopy } from "@/lib/i18n";
import type { SpectrumConfig } from "@/lib/types";

import { PercentSlider } from "./PercentSlider";
import { DynamicFrame, Question, useSaver } from "./parts";
import type { DynamicViewProps } from "./registry";

const formatDate = (iso: string) =>
  new Date(iso).toLocaleDateString("es", { day: "numeric", month: "long", year: "numeric" });

/**
 * `spectrum`: ubicarse entre dos extremos y ver la marca de la vez anterior. Ningún extremo
 * es mejor, por eso no hay colores de bien o mal. El historial solo lo ve la persona.
 */
export function SpectrumView({ config, dimensionCode, last, save }: DynamicViewProps<SpectrumConfig>) {
  const c = getCopy().dynamics.spectrum;
  const id = React.useId();
  const saver = useSaver(save);
  const [value, setValue] = React.useState(50);
  const [marked, setMarked] = React.useState(false);
  const previous = typeof last?.payload.value === "number" ? last.payload.value : null;

  function submit() {
    setMarked(true);
    void saver.run({ value });
  }

  return (
    <DynamicFrame
      eyebrow={config.eyebrow}
      dimensionCode={dimensionCode}
      saver={saver}
      action={marked ? null : { label: c.submit, disabled: false, run: submit }}
    >
      <Question id={id}>{config.question}</Question>
      <div className="flex flex-col gap-1">
        <PercentSlider
          value={value}
          onChange={setValue}
          disabled={marked}
          labelledBy={id}
          valueText={c.position
            .replace("{value}", String(value))
            .replace("{left}", config.left)
            .replace("{right}", config.right)}
          ghost={previous}
        />
        <div className="flex justify-between gap-6 font-sans text-sm text-fg">
          <span className="max-w-[45%]">{config.left}</span>
          <span className="max-w-[45%] text-right">{config.right}</span>
        </div>
      </div>
      {previous !== null && last && (
        <p className="font-sans text-sm tabular-nums text-fg">
          {c.previous.replace("{date}", formatDate(last.answered_at)).replace("{value}", String(previous))}
        </p>
      )}
      <p role="status" className="font-sans text-sm font-semibold tabular-nums text-fg empty:hidden">
        {saver.state === "saved" && c.saved.replace("{value}", String(value))}
      </p>
      <p className="font-sans text-xs text-fg-muted">{config.note ?? getCopy().dynamics.private}</p>
    </DynamicFrame>
  );
}
