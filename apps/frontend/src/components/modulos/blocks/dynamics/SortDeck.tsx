"use client";

import { motion } from "framer-motion";
import { ArrowRight, Check } from "lucide-react";
import * as React from "react";

import { getCopy } from "@/lib/i18n";
import { useShouldAnimate } from "@/lib/motion/useShouldAnimate";
import type { SortCard } from "@/lib/types";
import { cn } from "@/lib/utils";

import { DragZone, FOCUS, Reveal } from "./parts";

const SWIPE_PX = 80;

/** ¿Estas respuestas guardadas siguen sirviendo para estas tarjetas? */
export function validAnswers(raw: unknown, cards: SortCard[], groups: number): number[] | null {
  const ok =
    Array.isArray(raw) && raw.length === cards.length && raw.every((a) => Number.isInteger(a) && a >= 0 && a < groups);
  return ok ? (raw as number[]) : null;
}

/**
 * Una tarjeta y sus grupos. Los botones son la forma principal; deslizar es un atajo, solo
 * con dos grupos y con movimiento permitido. La respuesta se explica siempre y equivocarse
 * no va en rojo.
 */
export function SortCardStep({
  card,
  index,
  total,
  groups,
  picked,
  onPick,
}: {
  card: SortCard;
  index: number;
  total: number;
  groups: string[];
  picked: number | null;
  onPick: (group: number) => void;
}) {
  const c = getCopy().dynamics.sort;
  const shouldAnimate = useShouldAnimate();
  const canSwipe = shouldAnimate && groups.length === 2 && picked === null;
  const cardClass = "glass-inset flex min-h-32 items-center justify-center rounded-md p-5 text-center";
  const text = <p className="font-heading text-lg font-semibold leading-snug text-fg">{card.text}</p>;
  const right = picked === card.answer;

  return (
    <div className="flex flex-col gap-4">
      <p className="font-sans text-sm tabular-nums text-fg-muted">
        {c.card.replace("{n}", String(index + 1)).replace("{total}", String(total))}
      </p>
      {canSwipe ? (
        <DragZone>
          <motion.div
            key={index}
            drag="x"
            dragSnapToOrigin
            dragElastic={0.6}
            onDragEnd={(_, info) => {
              if (Math.abs(info.offset.x) >= SWIPE_PX) onPick(info.offset.x < 0 ? 0 : 1);
            }}
            className={cn(cardClass, "cursor-grab touch-pan-y active:cursor-grabbing")}
          >
            {text}
          </motion.div>
        </DragZone>
      ) : (
        <div className={cardClass}>{text}</div>
      )}
      <div role="group" aria-label={c.choose} className="grid grid-cols-2 gap-2">
        {groups.map((label, i) => {
          const isAnswer = picked !== null && i === card.answer;
          return (
            <button
              key={i}
              type="button"
              aria-pressed={picked === i}
              disabled={picked !== null}
              onClick={() => onPick(i)}
              className={cn(
                "flex min-h-14 items-center justify-center gap-2 rounded-md border px-3 py-2 font-sans text-sm font-semibold transition-colors disabled:cursor-default",
                groups.length === 3 && i === 2 && "col-span-2",
                isAnswer
                  ? "border-hg-green bg-hg-green-100 text-hg-green-700"
                  : picked === i
                    ? "border-border-strong bg-hg-linen text-hg-charcoal"
                    : "glass-inset border-transparent text-fg",
                FOCUS,
              )}
            >
              {isAnswer && <Check size={18} strokeWidth={2} aria-hidden className="shrink-0" />}
              {label}
            </button>
          );
        })}
      </div>
      {canSwipe && <p className="text-center font-sans text-xs text-fg-muted">{c.swipe}</p>}
      {picked !== null && (
        <Reveal>
          <p className="flex items-center gap-2 font-semibold">
            {right ? <Check size={18} strokeWidth={2} aria-hidden /> : <ArrowRight size={18} strokeWidth={2} aria-hidden />}
            {right ? c.correct : c.wasOther.replace("{label}", groups[card.answer])}
          </p>
          <p>{card.explanation}</p>
        </Reveal>
      )}
    </div>
  );
}

/** Resultado propio y repaso de lo que quedó en otro grupo. Sin comparar con nadie. */
export function SortSummary({
  cards,
  groups,
  answers,
  children,
}: {
  cards: SortCard[];
  groups: string[];
  answers: number[];
  children?: React.ReactNode;
}) {
  const c = getCopy().dynamics.sort;
  const missed = cards.filter((card, i) => card.answer !== answers[i]);
  return (
    <div className="flex flex-col gap-4">
      <div role="status" className="flex flex-col gap-1">
        <p className="font-heading text-3xl font-semibold tabular-nums text-fg">
          {c.score.replace("{score}", String(cards.length - missed.length)).replace("{total}", String(cards.length))}
        </p>
        {missed.length === 0 && <p className="font-sans text-sm text-fg">{c.allRight}</p>}
      </div>
      {children}
      {missed.length > 0 && (
        <section className="flex flex-col gap-2">
          <h3 className="font-heading text-sm font-semibold text-fg">{c.review}</h3>
          <ul className="flex flex-col gap-2">
            {missed.map((card) => (
              <li key={card.text} className="glass-inset rounded-md p-3 font-sans text-sm text-fg">
                <p className="font-semibold">{card.text}</p>
                <p className="text-fg-muted">
                  {c.wasOther.replace("{label}", groups[card.answer])}. {card.explanation}
                </p>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

/** Recorrido del mazo, compartido por `sort_cards` y el mini juego. */
export function useDeck(cards: SortCard[], initial: number[] | null) {
  const [answers, setAnswers] = React.useState<number[]>(initial ?? []);
  const [index, setIndex] = React.useState(initial ? cards.length : 0);
  const finished = index >= cards.length;
  return {
    answers,
    index,
    finished,
    picked: answers[index] ?? null,
    isLast: index === cards.length - 1,
    pick: (group: number) => setAnswers((a) => (a.length === index ? [...a, group] : a)),
    next: () => setIndex((i) => i + 1),
    reset: () => {
      setAnswers([]);
      setIndex(0);
    },
  };
}
