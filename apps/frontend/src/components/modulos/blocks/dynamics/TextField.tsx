"use client";

import { cn } from "@/lib/utils";

import { FIELD_BORDER } from "./parts";

/** Campo de texto libre de las dinámicas privadas. */
export function TextField({
  id,
  labelledBy,
  describedBy,
  value,
  maxLength,
  onChange,
}: {
  id?: string;
  labelledBy: string;
  describedBy?: string;
  value: string;
  maxLength: number;
  onChange: (value: string) => void;
}) {
  return (
    <textarea
      id={id}
      rows={3}
      value={value}
      maxLength={maxLength}
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      onChange={(e) => onChange(e.target.value)}
      className={cn(
        "glass-fill-strong w-full resize-none rounded-md border px-4 py-3 font-sans text-base text-fg",
        "focus:border-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2",
        FIELD_BORDER,
      )}
    />
  );
}
