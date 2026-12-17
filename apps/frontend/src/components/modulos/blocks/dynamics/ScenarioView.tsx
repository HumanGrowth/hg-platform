"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import { getCopy } from "@/lib/i18n";
import type { ScenarioConfig } from "@/lib/types";

import { DynamicFrame, OptionButton, Question, Reveal, useSaver } from "./parts";
import type { DynamicViewProps } from "./registry";

/** `scenario`: elegir qué hacer y ver la consecuencia probable. No hay respuesta correcta. */
export function ScenarioView({ config, dimensionCode, last, save }: DynamicViewProps<ScenarioConfig>) {
  const c = getCopy().dynamics.scenario;
  const id = React.useId();
  const saver = useSaver(save);
  const before = config.options[Number(last?.payload.option ?? -1)] ? Number(last?.payload.option) : null;
  const [picked, setPicked] = React.useState<number | null>(before);
  const [revealed, setRevealed] = React.useState(before !== null);

  function submit() {
    if (picked === null) return;
    setRevealed(true);
    void saver.run({ option: picked });
  }

  return (
    <DynamicFrame
      eyebrow={config.eyebrow}
      dimensionCode={dimensionCode}
      saver={saver}
      action={revealed ? null : { label: c.submit, disabled: picked === null, run: submit }}
    >
      <div className="flex flex-col gap-1">
        {config.character && <p className="font-sans text-sm font-semibold text-fg-muted">{config.character}</p>}
        <Question id={id}>{config.situation}</Question>
      </div>
      <div role="group" aria-labelledby={id} className="flex flex-col gap-2">
        {config.options.map((option, i) => (
          <OptionButton key={i} selected={picked === i} disabled={revealed} onClick={() => setPicked(i)}>
            {option.text}
          </OptionButton>
        ))}
      </div>
      {revealed && picked !== null && (
        <>
          <Reveal>
            <p className="font-semibold">{c.consequence}</p>
            <p>{config.options[picked].consequence}</p>
          </Reveal>
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => {
              setPicked(null);
              setRevealed(false);
            }}
          >
            {c.again}
          </Button>
        </>
      )}
    </DynamicFrame>
  );
}
