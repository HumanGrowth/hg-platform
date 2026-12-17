"use client";

import { Check } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { getCopy } from "@/lib/i18n";
import type { AssociatePair, PairsGameConfig } from "@/lib/types";
import { cn } from "@/lib/utils";

import { GameHeader, useBest } from "./GameParts";
import { DynamicFrame, FOCUS, useSaver } from "./parts";
import type { DynamicViewProps } from "./registry";

interface Tile {
  pair: number;
  text: string;
}

function shuffled(pairs: AssociatePair[]): Tile[] {
  const tiles = pairs.flatMap((p, pair) => [
    { pair, text: p.left },
    { pair, text: p.right },
  ]);
  for (let i = tiles.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
  }
  return tiles;
}

/**
 * Mecánica `associate` con pares. De memoria o, como alternativa accesible, con las cartas
 * a la vista. Nada se da vuelta solo: las cartas que no van juntas quedan abiertas hasta el
 * próximo toque. La marca son los intentos.
 */
export function PairsGame({ config, dimensionCode, last, save }: DynamicViewProps<PairsGameConfig>) {
  const copy = getCopy().dynamics;
  const c = copy.pairs;
  const saver = useSaver(save);
  const total = config.pairs.length;
  const { best, submit } = useBest(last, total, saver);
  const [tiles, setTiles] = React.useState(() => shuffled(config.pairs));
  const [faceUp, setFaceUp] = React.useState(false);
  const [open, setOpen] = React.useState<number[]>([]);
  const [matched, setMatched] = React.useState<number[]>([]);
  const [tries, setTries] = React.useState(0);
  const [message, setMessage] = React.useState("");
  const finished = matched.length === total;

  function pick(i: number) {
    const first = open.length === 1 ? open[0] : null;
    if (first === i) return setOpen([]);
    if (first === null) {
      setMessage("");
      return setOpen([i]);
    }
    const count = tries + 1;
    setTries(count);
    const { pair } = tiles[i];
    if (tiles[first].pair !== pair) {
      setMessage(c.missed);
      return setOpen([first, i]);
    }
    setOpen([]);
    setMatched([...matched, pair]);
    if (matched.length + 1 === total) {
      setMessage(c.done.replace("{n}", String(count)));
      void submit({ tries: count });
    } else {
      const { left, right } = config.pairs[pair];
      setMessage(c.matched.replace("{left}", left).replace("{right}", right));
    }
  }

  function restart() {
    setTiles(shuffled(config.pairs));
    setOpen([]);
    setMatched([]);
    setTries(0);
    setMessage("");
  }

  return (
    <DynamicFrame eyebrow={config.eyebrow} dimensionCode={dimensionCode} saver={saver} action={null}>
      <GameHeader
        config={config}
        dimensionCode={dimensionCode}
        running={!finished}
        best={best === null ? null : c.best.replace("{n}", String(best))}
      />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {tiles.map((tile, i) => {
          const done = matched.includes(tile.pair);
          const isOpen = open.includes(i);
          const visible = faceUp || done || isOpen;
          return (
            <button
              key={`${tile.pair}-${tile.text}`}
              type="button"
              disabled={done}
              aria-pressed={isOpen}
              aria-label={
                done ? c.pairOf.replace("{text}", tile.text) : visible ? tile.text : c.hidden.replace("{n}", String(i + 1))
              }
              onClick={() => pick(i)}
              className={cn(
                "flex min-h-16 items-center justify-center gap-1.5 rounded-md border px-2 py-2 text-center font-sans text-sm font-semibold transition-colors disabled:cursor-default",
                done
                  ? "border-hg-green bg-hg-green-100 text-hg-green-700"
                  : isOpen
                    ? "border-border-strong bg-hg-linen text-hg-charcoal"
                    : "glass-inset border-transparent text-fg",
                FOCUS,
              )}
            >
              {done && <Check size={16} strokeWidth={2} aria-hidden className="shrink-0" />}
              {visible ? tile.text : <span aria-hidden>?</span>}
            </button>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="min-h-5 font-sans text-sm text-fg">
          {message}
        </p>
        <p className="font-sans text-sm tabular-nums text-fg-muted">{c.tries.replace("{n}", String(tries))}</p>
      </div>
      <Button variant="secondary" className="self-start" onClick={finished ? restart : () => setFaceUp(!faceUp)}>
        {finished ? copy.sort.again : faceUp ? c.closed : c.open}
      </Button>
    </DynamicFrame>
  );
}
