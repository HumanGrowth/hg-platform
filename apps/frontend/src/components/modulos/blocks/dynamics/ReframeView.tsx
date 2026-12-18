"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import { getCopy } from "@/lib/i18n";
import type { ReframeConfig } from "@/lib/types";
import { cn } from "@/lib/utils";

import { DynamicFrame, FOCUS, Reveal, useSaver } from "./parts";
import type { DynamicViewProps } from "./registry";
import { TextField } from "./TextField";
import { flaggedIndexes, normalize } from "./text";

const TEXT_MAX = 500;

/** `reframe`: marcar las palabras que cierran y reescribir la frase. Privado. */
export function ReframeView({ config, dimensionCode, last, save }: DynamicViewProps<ReframeConfig>) {
  const copy = getCopy().dynamics;
  const c = copy.reframe;
  const id = React.useId();
  const saver = useSaver(save);
  const words = React.useMemo(() => config.sentence.split(/\s+/), [config.sentence]);
  const flagged = React.useMemo(() => flaggedIndexes(words, config.flagged_words), [words, config.flagged_words]);
  const before = typeof last?.payload.text === "string" ? last.payload.text : "";

  const [marked, setMarked] = React.useState<ReadonlySet<number>>(new Set());
  const [step, setStep] = React.useState<"mark" | "write" | "done">(before ? "done" : "mark");
  const [text, setText] = React.useState(before);
  const [showExample, setShowExample] = React.useState(false);
  const found = [...flagged].filter((i) => marked.has(i)).length;

  function toggle(i: number) {
    const next = new Set(marked);
    if (!next.delete(i)) next.add(i);
    setMarked(next);
  }
  function submit() {
    setStep("done");
    const list = [...marked].sort((a, b) => a - b).map((i) => normalize(words[i]));
    void saver.run({ marked: list.filter(Boolean), text: text.trim() });
  }

  return (
    <DynamicFrame
      eyebrow={config.eyebrow}
      dimensionCode={dimensionCode}
      saver={saver}
      action={
        step === "mark"
          ? { label: c.check, disabled: marked.size === 0, run: () => setStep("write") }
          : step === "write"
            ? { label: c.submit, disabled: !text.trim(), run: submit }
            : null
      }
    >
      <div role="group" aria-label={config.sentence} className="flex flex-wrap gap-x-1 gap-y-1">
        {words.map((word, i) => {
          const isFlagged = step !== "mark" && flagged.has(i);
          return (
            <button
              key={i}
              type="button"
              aria-pressed={marked.has(i)}
              disabled={step !== "mark"}
              onClick={() => toggle(i)}
              className={cn(
                "min-h-11 min-w-11 rounded-md border px-2 font-heading text-lg font-semibold text-fg transition-colors disabled:cursor-default",
                marked.has(i) ? "border-border-strong bg-hg-linen text-hg-charcoal" : "border-transparent",
                isFlagged && "underline decoration-hg-amber decoration-[3px] underline-offset-4",
                FOCUS,
              )}
            >
              {word}
            </button>
          );
        })}
      </div>
      {step === "mark" ? (
        <p className="font-sans text-sm text-fg">{c.tap}</p>
      ) : (
        <Reveal>
          {marked.size > 0 && (
            <p className="font-semibold">
              {c.found.replace("{n}", String(found)).replace("{total}", String(flagged.size))}
            </p>
          )}
          <p>{c.flagged.replace("{list}", config.flagged_words.map((w) => `«${w}»`).join(", "))}</p>
          {config.tags.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {config.tags.map((tag) => (
                <li key={tag} className="rounded-full border border-border-strong px-3 py-1 text-xs font-semibold text-fg">
                  {tag}
                </li>
              ))}
            </ul>
          )}
        </Reveal>
      )}
      {step === "write" && (
        <div className="flex flex-col gap-2">
          <p id={id} className="font-heading text-base font-semibold text-fg">
            {c.write}
          </p>
          <TextField labelledBy={id} value={text} maxLength={TEXT_MAX} onChange={setText} />
        </div>
      )}
      {step === "done" && (
        <div className="flex flex-col gap-1 font-sans text-fg">
          <p className="text-sm text-fg-muted">{c.yours}</p>
          <p className="whitespace-pre-line text-base">{text}</p>
        </div>
      )}
      {step !== "mark" &&
        config.example &&
        (showExample ? (
          <p className="font-sans text-sm italic text-fg">{config.example}</p>
        ) : (
          <Button variant="secondary" className="self-start" onClick={() => setShowExample(true)}>
            {c.example}
          </Button>
        ))}
      <p className="font-sans text-xs text-fg-muted">{copy.private}</p>
    </DynamicFrame>
  );
}
