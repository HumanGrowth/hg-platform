import * as React from "react";

import type { Block, BlockProgressOut } from "@/lib/types";
import { cn } from "@/lib/utils";

/**
 * Barra de progreso segmentada de los players (y del cierre): un segmento por bloque,
 * 4 px de alto. El track es `.glass-track` (token medido en glass-contrast.test); el
 * relleno es `bg-primary`.
 *
 * Con `onJumpBack`, los segmentos completados ANTERIORES al actual son botones de 44 px
 * de alto; hacia adelante nunca se salta.
 */
export function SegmentedProgress({
  blocks,
  blockProgress,
  currentIndex,
  onJumpBack,
  className,
}: {
  blocks: Block[];
  blockProgress: BlockProgressOut[];
  /** Índice del paso actual; `blocks.length` = unit terminada. */
  currentIndex: number;
  onJumpBack?: (index: number) => void;
  className?: string;
}) {
  const total = blocks.length;
  const step = Math.min(currentIndex + 1, total);
  return (
    <div className={cn("relative", className)}>
      <div
        role="progressbar"
        aria-label={`Paso ${step} de ${total}`}
        aria-valuemin={1}
        aria-valuemax={total}
        aria-valuenow={step}
        className="sr-only"
      />
      <div className="flex gap-1">
        {blocks.map((b, i) => {
          const completed = blockProgress.some((bp) => bp.unit_block_id === b.id && bp.status === "completed");
          const track = (
            <span className="glass-track block h-1 w-full overflow-hidden rounded-[2px]">
              <span
                className={cn(
                  "block h-full rounded-[2px] bg-primary transition-[width] duration-base motion-reduce:transition-none",
                  completed ? "w-full" : i === currentIndex ? "w-1/2" : "w-0",
                )}
              />
            </span>
          );
          return onJumpBack && completed && i < currentIndex ? (
            <button
              key={b.id}
              type="button"
              aria-label={`Volver al paso ${i + 1}`}
              onClick={() => onJumpBack(i)}
              className="flex h-11 flex-1 items-center rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
            >
              {track}
            </button>
          ) : (
            <span key={b.id} aria-hidden className={cn("flex flex-1 items-center", onJumpBack && "h-11")}>
              {track}
            </span>
          );
        })}
      </div>
    </div>
  );
}
