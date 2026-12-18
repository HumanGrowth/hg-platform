"use client";

import * as React from "react";

import { CITATION_TIER_LABEL } from "@/components/modulos/blocks/citation-tier";
import { getCopy } from "@/lib/i18n";
import type { PredictRevealConfig } from "@/lib/types";
import { cn } from "@/lib/utils";

import { PercentSlider } from "./PercentSlider";
import { DynamicFrame, Question, Reveal, useSaver } from "./parts";
import type { DynamicViewProps } from "./registry";

/** `predict_reveal`: predecir un porcentaje y ver el dato con su fuente. Sin nota. */
export function PredictRevealView({ config, dimensionCode, last, save }: DynamicViewProps<PredictRevealConfig>) {
  const c = getCopy().dynamics.predict;
  const id = React.useId();
  const saver = useSaver(save);
  const before = typeof last?.payload.guess === "number" ? last.payload.guess : null;
  const [guess, setGuess] = React.useState(before ?? 50);
  const [revealed, setRevealed] = React.useState(before !== null);
  const { citation } = config;

  function submit() {
    setRevealed(true);
    void saver.run({ guess });
  }

  return (
    <DynamicFrame
      eyebrow={config.eyebrow}
      dimensionCode={dimensionCode}
      saver={saver}
      action={revealed ? null : { label: c.submit, disabled: false, run: submit }}
    >
      <Question id={id}>{config.question}</Question>
      {!revealed ? (
        <div className="flex flex-col items-center gap-2">
          <output className="font-heading text-5xl font-semibold tabular-nums text-fg">{guess}%</output>
          <div className="w-full">
            <PercentSlider value={guess} onChange={setGuess} labelledBy={id} valueText={`${guess}%`} />
          </div>
        </div>
      ) : (
        <Reveal className="gap-4">
          <Bar label={c.actual} value={config.value} strong />
          <Bar label={c.guess} value={guess} />
          <p>{config.explanation}</p>
          <p className="text-xs text-fg-muted">
            {CITATION_TIER_LABEL[citation.tier] ?? citation.tier}: {citation.text}
            <br />
            {c.source}: {citation.source}
            {/^https?:\/\//.test(citation.doi_or_url) && (
              <>
                {" · "}
                <a href={citation.doi_or_url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                  {c.openSource}
                </a>
              </>
            )}
          </p>
        </Reveal>
      )}
    </DynamicFrame>
  );
}

function Bar({ label, value, strong = false }: { label: string; value: number; strong?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="flex items-baseline justify-between">
        <span>{label}</span>
        <span className={cn("font-heading font-semibold tabular-nums", strong ? "text-3xl" : "text-base")}>
          {value.toLocaleString("es")}%
        </span>
      </p>
      <span aria-hidden className="glass-track block h-2 overflow-hidden rounded-full">
        <span
          className={cn("block h-full rounded-full", strong ? "bg-primary" : "bg-border-strong")}
          style={{ width: `${value}%` }}
        />
      </span>
    </div>
  );
}
