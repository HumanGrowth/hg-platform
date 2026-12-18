import { ChevronLeft, X } from "lucide-react";
import * as React from "react";

import { SegmentedProgress } from "@/components/modulos/SegmentedProgress";
import type { BlockAction } from "@/components/modulos/stage/block-action";
import { blockLabel } from "@/components/modulos/stage/block-labels";
import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import type { BlockProgressOut, LearningUnitDetail } from "@/lib/types";
import { cn } from "@/lib/utils";

export const CHIP =
  "glass-fill glass-edge flex h-11 w-11 shrink-0 items-center justify-center rounded-full border text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2 disabled:opacity-40";

/** Cabecera de los dos players: progreso segmentado, cerrar y tipo de bloque. */
export function PlayerHeader({
  unit,
  blockProgress,
  currentIndex,
  onJumpBack,
  onClose,
  className,
}: {
  unit: LearningUnitDetail;
  blockProgress: BlockProgressOut[];
  currentIndex: number;
  onJumpBack: (index: number) => void;
  onClose: () => void;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col", className)}>
      <SegmentedProgress
        blocks={unit.blocks}
        blockProgress={blockProgress}
        currentIndex={currentIndex}
        onJumpBack={onJumpBack}
      />
      <div className="flex items-center justify-between gap-3">
        <button type="button" onClick={onClose} aria-label="Cerrar" className={CHIP}>
          <X size={20} strokeWidth={1.8} />
        </button>
        <Eyebrow>{blockLabel(unit.blocks[currentIndex])}</Eyebrow>
        <span aria-hidden className="w-11" />
      </div>
    </div>
  );
}

/**
 * Pie de los dos players. El primario es la acción del bloque («Enviar») mientras la
 * haya; después, «Continuar». Nunca avanza solo. Un bloque con acción pendiente se
 * puede saltar si es opcional o si ya se completó antes.
 */
export function PlayerFooter({
  action,
  canAdvance,
  isFirst,
  onPrev,
  onNext,
  children,
  className,
}: {
  action: BlockAction | null;
  canAdvance: boolean;
  isFirst: boolean;
  onPrev: () => void;
  onNext: () => void;
  /** Controles extra entre «Volver» y el primario (modo foco del player desktop). */
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <button type="button" onClick={onPrev} disabled={isFirst} aria-label="Volver" className={CHIP}>
        <ChevronLeft size={20} strokeWidth={1.8} />
      </button>
      {children}
      {action && canAdvance && (
        <Button variant="secondary" onClick={onNext} className="h-[52px]">
          Saltar
        </Button>
      )}
      <Button
        size="lg"
        onClick={action ? action.run : onNext}
        disabled={action ? action.disabled : !canAdvance}
        // En pantallas de 320 px una etiqueta larga va en dos líneas en vez de salirse.
        className="h-[52px] min-w-0 flex-1 whitespace-normal px-3 leading-tight"
      >
        {action ? action.label : "Continuar"}
      </Button>
    </div>
  );
}
