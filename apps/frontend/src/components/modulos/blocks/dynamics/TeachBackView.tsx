"use client";

import { Check } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { getCopy } from "@/lib/i18n";
import type { TeachBackConfig } from "@/lib/types";
import { cn } from "@/lib/utils";

import { DynamicFrame, Question, Reveal, useSaver } from "./parts";
import type { DynamicViewProps } from "./registry";
import { TextField } from "./TextField";
import { ideaAppears } from "./text";

/**
 * `teach_back`: explicar la idea en una frase. Las ideas se detectan por coincidencia de
 * palabras, sin AI: orientan, no ponen nota ni impiden guardar. Privado.
 */
export function TeachBackView({ config, dimensionCode, last, save }: DynamicViewProps<TeachBackConfig>) {
  const copy = getCopy().dynamics;
  const c = copy.teachBack;
  const id = React.useId();
  const countId = React.useId();
  const saver = useSaver(save);
  const before = typeof last?.payload.text === "string" ? last.payload.text : "";
  const [text, setText] = React.useState(before);
  const [done, setDone] = React.useState(before !== "");
  const [showModel, setShowModel] = React.useState(false);

  function submit() {
    setDone(true);
    void saver.run({ text: text.trim() });
  }

  return (
    <DynamicFrame
      eyebrow={config.eyebrow}
      dimensionCode={dimensionCode}
      saver={saver}
      action={done ? null : { label: c.submit, disabled: !text.trim(), run: submit }}
    >
      <Question id={id}>{config.prompt}</Question>
      {done ? (
        <div className="flex flex-col gap-1 font-sans text-fg">
          <p className="text-sm text-fg-muted">{c.yours}</p>
          <p className="whitespace-pre-line text-base">{text}</p>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <TextField labelledBy={id} describedBy={countId} value={text} maxLength={config.max_chars} onChange={setText} />
          <p id={countId} className="self-end font-sans text-xs tabular-nums text-fg-muted">
            {c.left.replace("{n}", String(text.length)).replace("{max}", String(config.max_chars))}
          </p>
        </div>
      )}
      <section className="flex flex-col gap-2">
        <h3 className="font-sans text-sm font-semibold text-fg">{c.ideas}</h3>
        <ul className="flex flex-wrap gap-2">
          {config.key_ideas.map((idea) => {
            const detected = ideaAppears(idea, text);
            return (
              <li
                key={idea}
                className={cn(
                  "flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-sans text-sm",
                  detected ? "border-hg-green bg-hg-green-100 font-semibold text-hg-green-700" : "border-dashed border-border-strong text-fg",
                )}
              >
                {detected && <Check size={16} strokeWidth={2} aria-hidden />}
                <span aria-hidden>{idea}</span>
                <span className="sr-only">{(detected ? c.detected : c.missing).replace("{idea}", idea)}</span>
              </li>
            );
          })}
        </ul>
      </section>
      {done &&
        (showModel ? (
          <Reveal>
            <p>{config.model_answer}</p>
          </Reveal>
        ) : (
          <Button variant="secondary" className="self-start" onClick={() => setShowModel(true)}>
            {c.model}
          </Button>
        ))}
      <p className="font-sans text-xs text-fg-muted">{copy.private}</p>
    </DynamicFrame>
  );
}
