"use client";

import * as React from "react";

import { DragZone, FOCUS } from "./parts";
import { cn } from "@/lib/utils";

/** El centro del control recorre el ancho menos su propio diámetro (24 px). */
const at = (value: number) => `calc(12px + (100% - 24px) * ${value / 100})`;

/**
 * Deslizador de 0 a 100. Es un `<input type="range">` nativo: teclado y lector de pantalla
 * funcionan sin código propio. `ghost` dibuja una marca fija (la respuesta anterior).
 */
export function PercentSlider({
  value,
  onChange,
  disabled,
  labelledBy,
  valueText,
  ghost,
}: {
  value: number;
  onChange: (value: number) => void;
  disabled?: boolean;
  labelledBy: string;
  valueText: string;
  ghost?: number | null;
}) {
  return (
    <DragZone className="relative flex h-11 items-center">
      {ghost != null && (
        <span
          aria-hidden
          data-testid="ghost-mark"
          className="pointer-events-none absolute h-8 w-8 -translate-x-1/2 rounded-full border-2 border-dashed border-fg-muted"
          style={{ left: at(ghost) }}
        />
      )}
      <input
        type="range"
        min={0}
        max={100}
        step={1}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-labelledby={labelledBy}
        aria-valuetext={valueText}
        className={cn("percent-slider relative h-11 w-full cursor-pointer rounded-md disabled:cursor-default", FOCUS)}
        style={{ "--value": `${value}%` } as React.CSSProperties}
      />
    </DragZone>
  );
}
