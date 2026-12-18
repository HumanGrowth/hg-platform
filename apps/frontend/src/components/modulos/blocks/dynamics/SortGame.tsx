"use client";

import { Button } from "@/components/ui/button";
import { getCopy } from "@/lib/i18n";
import type { SortGameConfig } from "@/lib/types";

import { GameHeader, useBest } from "./GameParts";
import { DynamicFrame, useSaver } from "./parts";
import type { DynamicViewProps } from "./registry";
import { SortCardStep, SortSummary, useDeck } from "./SortDeck";

/** Mecánica `sort`: el mismo mazo de `sort_cards` con 2 a 4 categorías. */
export function SortGame({ config, dimensionCode, last, save }: DynamicViewProps<SortGameConfig>) {
  const c = getCopy().dynamics.sort;
  const saver = useSaver(save);
  const total = config.cards.length;
  const { best, submit } = useBest(last, total, saver);
  const deck = useDeck(config.cards, null);

  function next() {
    if (deck.isLast) void submit({ answers: deck.answers });
    deck.next();
  }

  return (
    <DynamicFrame
      eyebrow={config.eyebrow}
      dimensionCode={dimensionCode}
      saver={saver}
      action={
        deck.finished ? null : { label: deck.isLast ? c.result : c.next, disabled: deck.picked === null, run: next }
      }
    >
      <GameHeader
        config={config}
        dimensionCode={dimensionCode}
        running={!deck.finished}
        best={best === null ? null : c.score.replace("{score}", String(best)).replace("{total}", String(total))}
      />
      {deck.finished ? (
        <SortSummary cards={config.cards} groups={config.categories} answers={deck.answers}>
          <Button variant="secondary" onClick={deck.reset} className="self-start">
            {c.again}
          </Button>
        </SortSummary>
      ) : (
        <SortCardStep
          card={config.cards[deck.index]}
          index={deck.index}
          total={total}
          groups={config.categories}
          picked={deck.picked}
          onPick={deck.pick}
        />
      )}
    </DynamicFrame>
  );
}
