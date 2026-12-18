"use client";

import { Button } from "@/components/ui/button";
import { getCopy } from "@/lib/i18n";
import type { SortCardsConfig } from "@/lib/types";

import { DynamicFrame, useSaver } from "./parts";
import type { DynamicViewProps } from "./registry";
import { SortCardStep, SortSummary, useDeck, validAnswers } from "./SortDeck";

/** `sort_cards`: clasificar tarjetas en dos grupos, con explicación y nota propia. */
export function SortCardsView({ config, dimensionCode, last, save }: DynamicViewProps<SortCardsConfig>) {
  const c = getCopy().dynamics.sort;
  const saver = useSaver(save);
  const deck = useDeck(config.cards, validAnswers(last?.payload.answers, config.cards, config.labels.length));

  function next() {
    if (deck.isLast) void saver.run({ answers: deck.answers });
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
      {deck.finished ? (
        <SortSummary cards={config.cards} groups={config.labels} answers={deck.answers}>
          <Button variant="secondary" onClick={deck.reset} className="self-start">
            {c.again}
          </Button>
        </SortSummary>
      ) : (
        <SortCardStep
          card={config.cards[deck.index]}
          index={deck.index}
          total={config.cards.length}
          groups={config.labels}
          picked={deck.picked}
          onPick={deck.pick}
        />
      )}
    </DynamicFrame>
  );
}
