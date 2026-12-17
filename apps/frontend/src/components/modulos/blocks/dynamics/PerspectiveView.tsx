"use client";

import * as React from "react";

import { getCopy } from "@/lib/i18n";
import type { PerspectiveConfig } from "@/lib/types";

import { DynamicFrame, OptionButton, Question, Reveal, useSaver } from "./parts";
import type { DynamicViewProps } from "./registry";

/** `perspective`: leer el caso desde el otro lado, elegir emociones y ver la lección. */
export function PerspectiveView({ config, dimensionCode, last, save }: DynamicViewProps<PerspectiveConfig>) {
  const c = getCopy().dynamics.perspective;
  const id = React.useId();
  const saver = useSaver(save);
  const [picks, setPicks] = React.useState<number[]>(() => {
    const saved = last?.payload.picks;
    return Array.isArray(saved) ? saved.filter((p) => config.emotions[p] !== undefined) : [];
  });
  const [revealed, setRevealed] = React.useState(picks.length > 0);
  const full = picks.length >= config.max_pick;

  const toggle = (i: number) => setPicks((p) => (p.includes(i) ? p.filter((x) => x !== i) : [...p, i]));
  function submit() {
    setRevealed(true);
    void saver.run({ picks });
  }

  return (
    <DynamicFrame
      eyebrow={config.eyebrow}
      dimensionCode={dimensionCode}
      saver={saver}
      action={revealed ? null : { label: c.submit, disabled: picks.length === 0, run: submit }}
    >
      <figure className="flex flex-col gap-2">
        <figcaption className="font-sans text-sm font-semibold text-fg-muted">
          {c.from.replace("{name}", config.from)}
        </figcaption>
        <Question>{config.message}</Question>
      </figure>
      {revealed ? (
        <Reveal>
          <p className="text-fg-muted">{c.yours.replace("{list}", picks.map((p) => config.emotions[p]).join(", "))}</p>
          <p className="text-base">{config.lesson}</p>
        </Reveal>
      ) : (
        <div className="flex flex-col gap-2">
          <p id={id} className="font-sans text-sm text-fg">
            {c.prompt.replace("{n}", String(config.max_pick))}
          </p>
          <div role="group" aria-labelledby={id} className="grid grid-cols-2 gap-2">
            {config.emotions.map((emotion, i) => (
              <OptionButton
                key={i}
                selected={picks.includes(i)}
                disabled={full && !picks.includes(i)}
                onClick={() => toggle(i)}
                className="disabled:opacity-40"
              >
                {emotion}
              </OptionButton>
            ))}
          </div>
        </div>
      )}
    </DynamicFrame>
  );
}
