"use client";

import { Minus, Plus } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { getCopy } from "@/lib/i18n";
import type { AllocateGameConfig } from "@/lib/types";
import { cn } from "@/lib/utils";

import { GameHeader, useBest } from "./GameParts";
import { DynamicFrame, FOCUS, Reveal, useSaver } from "./parts";
import type { DynamicViewProps } from "./registry";

/** Con totales grandes se avanza de a 5 para no tocar cien veces. */
const stepFor = (total: number) => (total > 20 ? 5 : 1);

/** Cuánto coincide el reparto con la referencia, de 0 a 100. Igual que en el servidor. */
export function matchPercent(amounts: number[], reference: number[], total: number): number {
  const moved = amounts.reduce((sum, a, i) => sum + Math.abs(a - reference[i]), 0) / 2;
  return Math.round(100 * (1 - moved / total));
}

/** Mecánica `allocate`: repartir un total y compararlo con una referencia con fuente. */
export function AllocateGame({ config, dimensionCode, last, save }: DynamicViewProps<AllocateGameConfig>) {
  const copy = getCopy().dynamics;
  const c = copy.allocate;
  const saver = useSaver(save);
  const { total, options, reference } = config;
  const { best, submit } = useBest(last, 100, saver);
  const [amounts, setAmounts] = React.useState<number[]>(() => options.map(() => 0));
  const [compared, setCompared] = React.useState(false);
  const left = total - amounts.reduce((sum, a) => sum + a, 0);
  const step = stepFor(total);

  const change = (i: number, delta: number) =>
    setAmounts(amounts.map((a, k) => (k === i ? a + (delta > 0 ? Math.min(delta, left) : Math.max(delta, -a)) : a)));

  return (
    <DynamicFrame
      eyebrow={config.eyebrow}
      dimensionCode={dimensionCode}
      saver={saver}
      action={
        compared
          ? null
          : {
              label: c.submit,
              disabled: left !== 0,
              run: () => {
                setCompared(true);
                void submit({ amounts });
              },
            }
      }
    >
      <GameHeader
        config={config}
        dimensionCode={dimensionCode}
        running={!compared}
        best={best === null ? null : c.best.replace("{n}", String(best))}
      />
      {!compared ? (
        <>
          <p aria-live="polite" className="font-heading text-base font-semibold tabular-nums text-fg">
            {c.left.replace("{n}", String(left)).replace("{total}", String(total))}
          </p>
          <ul className="flex flex-col gap-2">
            {options.map((option, i) => (
              <li key={i} className="glass-inset flex items-center gap-2 rounded-md py-1 pl-4 pr-1">
                <span className="flex-1 font-sans text-sm text-fg">{option}</span>
                <Stepper
                  label={c.less.replace("{step}", String(step)).replace("{option}", option)}
                  disabled={amounts[i] === 0}
                  onClick={() => change(i, -step)}
                >
                  <Minus size={18} strokeWidth={2} aria-hidden />
                </Stepper>
                <output aria-label={option} className="w-9 text-center font-heading text-lg font-semibold tabular-nums text-fg">
                  {amounts[i]}
                </output>
                <Stepper
                  label={c.more.replace("{step}", String(step)).replace("{option}", option)}
                  disabled={left === 0}
                  onClick={() => change(i, step)}
                >
                  <Plus size={18} strokeWidth={2} aria-hidden />
                </Stepper>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <Reveal>
            <p className="font-heading text-xl font-semibold tabular-nums">
              {c.match.replace("{n}", String(matchPercent(amounts, reference.values, total)))}
            </p>
            <table className="w-full tabular-nums">
              <thead className="text-xs text-fg-muted">
                <tr>
                  <td />
                  <th scope="col" className="py-1 text-right font-semibold">{c.yours}</th>
                  <th scope="col" className="py-1 text-right font-semibold">{c.reference}</th>
                </tr>
              </thead>
              <tbody>
                {options.map((option, i) => (
                  <tr key={i} className="border-t border-border">
                    <th scope="row" className="py-2 text-left font-normal">{option}</th>
                    <td className="py-2 text-right font-semibold">{amounts[i]}</td>
                    <td className="py-2 text-right">{reference.values[i]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-fg-muted">{c.source.replace("{source}", reference.source)}</p>
          </Reveal>
          <Button
            variant="secondary"
            className="self-start"
            onClick={() => {
              setAmounts(options.map(() => 0));
              setCompared(false);
            }}
          >
            {copy.sort.again}
          </Button>
        </>
      )}
    </DynamicFrame>
  );
}

function Stepper({ label, ...props }: { label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-label={label}
      className={cn("flex h-11 w-11 items-center justify-center rounded-full text-fg disabled:opacity-40", FOCUS)}
      {...props}
    />
  );
}
