"use client";

import * as React from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getCopy } from "@/lib/i18n";
import type { BridgeGameConfig } from "@/lib/types";

import { GameHeader, useBest } from "./GameParts";
import { DynamicFrame, FIELD_BORDER, Reveal, useSaver } from "./parts";
import type { DynamicViewProps } from "./registry";
import { normalize } from "./text";

/** Mecánica `associate` con rondas: la palabra que une las pistas. */
export function BridgeGame({ config, dimensionCode, last, save }: DynamicViewProps<BridgeGameConfig>) {
  const copy = getCopy().dynamics;
  const c = copy.bridge;
  const saver = useSaver(save);
  const total = config.rounds.length;
  const { best, submit } = useBest(last, total, saver);
  const [texts, setTexts] = React.useState<string[]>([]);
  const [draft, setDraft] = React.useState("");
  const [hint, setHint] = React.useState(false);
  const [index, setIndex] = React.useState(0);
  const finished = index >= total;
  const round = config.rounds[index];
  const checked = texts.length > index;

  const isRight = (text: string, i: number) => {
    const r = config.rounds[i];
    return [r.answer, ...r.accept_variants].some((v) => normalize(v) === normalize(text));
  };
  const score = (n: number) => copy.sort.score.replace("{score}", String(n)).replace("{total}", String(total));

  function check() {
    if (draft.trim() && !checked) setTexts([...texts, draft.trim()]);
  }
  function next() {
    if (index === total - 1) void submit({ texts });
    setIndex(index + 1);
    setDraft("");
    setHint(false);
  }
  function restart() {
    setTexts([]);
    setIndex(0);
  }

  return (
    <DynamicFrame
      eyebrow={config.eyebrow}
      dimensionCode={dimensionCode}
      saver={saver}
      action={
        finished
          ? null
          : checked
            ? { label: index === total - 1 ? c.result : c.next, disabled: false, run: next }
            : { label: c.check, disabled: !draft.trim(), run: check }
      }
    >
      <GameHeader
        config={config}
        dimensionCode={dimensionCode}
        running={!finished}
        best={best === null ? null : score(best)}
      />
      {finished ? (
        <>
          <p role="status" className="font-heading text-3xl font-semibold tabular-nums text-fg">
            {score(texts.filter(isRight).length)}
          </p>
          <Button variant="secondary" onClick={restart} className="self-start">
            {copy.sort.again}
          </Button>
        </>
      ) : (
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            check();
          }}
        >
          <p className="font-sans text-sm tabular-nums text-fg-muted">
            {c.round.replace("{n}", String(index + 1)).replace("{total}", String(total))}
          </p>
          <p className="font-sans text-sm text-fg">{c.prompt}</p>
          <ul className="flex flex-wrap gap-2">
            {round.clues.map((clue) => (
              <li key={clue} className="glass-inset rounded-md px-4 py-3 font-heading text-base font-semibold text-fg">
                {clue}
              </li>
            ))}
          </ul>
          <Input
            key={index}
            aria-label={c.input}
            placeholder={c.input}
            value={draft}
            maxLength={80}
            disabled={checked}
            autoComplete="off"
            className={FIELD_BORDER}
            onChange={(e) => setDraft(e.target.value)}
          />
          {checked ? (
            <Reveal>
              <p className="font-semibold">
                {(isRight(texts[index], index) ? c.correct : c.other).replace("{answer}", `«${round.answer}»`)}
              </p>
            </Reveal>
          ) : (
            round.hint &&
            (hint ? (
              <p role="status" className="font-sans text-sm text-fg">
                {round.hint}
              </p>
            ) : (
              <Button variant="secondary" className="self-start" onClick={() => setHint(true)}>
                {c.hint}
              </Button>
            ))
          )}
        </form>
      )}
    </DynamicFrame>
  );
}
