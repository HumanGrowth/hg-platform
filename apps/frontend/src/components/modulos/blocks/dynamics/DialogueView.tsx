"use client";

import * as React from "react";

import { getCopy } from "@/lib/i18n";
import type { DialogueConfig } from "@/lib/types";
import { cn } from "@/lib/utils";

import { DynamicFrame, OptionButton, useSaver } from "./parts";
import type { DynamicViewProps } from "./registry";
import { validReplies } from "./text";

/** `dialogue`: conversación con guion fijo, sin AI. Cada respuesta trae reacción y nota. */
export function DialogueView({ config, dimensionCode, last, save }: DynamicViewProps<DialogueConfig>) {
  const c = getCopy().dynamics.dialogue;
  const saver = useSaver(save);
  const { turns } = config;
  const before = validReplies(last?.payload.replies, turns.map((t) => t.replies.length));
  const [replies, setReplies] = React.useState<number[]>(before ?? []);
  // Turno en pantalla; igual a `turns.length` cuando la conversación terminó.
  const [turn, setTurn] = React.useState(before ? turns.length : 0);
  const answered = replies.length > turn;
  const isLast = turn === turns.length - 1;
  const finished = turn >= turns.length;

  function next() {
    if (isLast) void saver.run({ replies });
    setTurn(turn + 1);
  }

  return (
    <DynamicFrame
      eyebrow={config.eyebrow}
      dimensionCode={dimensionCode}
      saver={saver}
      action={finished ? null : { label: isLast ? c.finish : c.next, disabled: !answered, run: next }}
    >
      <ol aria-live="polite" className="flex flex-col gap-4">
        {turns.slice(0, turn + 1).map((t, i) => {
          const reply = t.replies[replies[i]];
          return (
            <li key={i} className="flex flex-col gap-2">
              <Bubble who={config.character}>{t.line}</Bubble>
              {reply && (
                <>
                  <Bubble who={c.you} own>
                    {reply.text}
                  </Bubble>
                  <Bubble who={config.character}>{reply.reaction}</Bubble>
                  <p className="border-l-2 border-hg-amber pl-3 font-sans text-sm text-fg">{reply.note}</p>
                </>
              )}
            </li>
          );
        })}
      </ol>
      {!finished && !answered && (
        <div role="group" aria-label={c.reply} className="flex flex-col gap-2">
          {turns[turn].replies.map((r, i) => (
            <OptionButton key={i} selected={false} onClick={() => setReplies([...replies, i])}>
              {r.text}
            </OptionButton>
          ))}
        </div>
      )}
      {finished && <p className="font-sans text-sm font-semibold text-fg">{c.done}</p>}
    </DynamicFrame>
  );
}

function Bubble({ who, own = false, children }: { who: string; own?: boolean; children: string }) {
  return (
    <div className={cn("flex max-w-[85%] flex-col gap-1", own ? "items-end self-end" : "items-start self-start")}>
      <span className="font-sans text-xs text-fg-muted">{who}</span>
      <p
        className={cn(
          "rounded-md px-4 py-2.5 font-sans text-sm",
          own ? "bg-hg-green-100 text-hg-green-700" : "glass-inset text-fg",
        )}
      >
        {children}
      </p>
    </div>
  );
}
