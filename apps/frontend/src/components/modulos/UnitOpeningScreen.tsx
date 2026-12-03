"use client";

import { motion } from "framer-motion";
import * as React from "react";

import { AccentText } from "@/components/modulos/stage/AccentText";
import { blockLabel } from "@/components/modulos/stage/block-labels";
import { GLASS_SURFACE } from "@/components/modulos/stage/surface";
import { UnitStage } from "@/components/modulos/stage/UnitStage";
import { MotifDots } from "@/components/ui/brand";
import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { HexIcon } from "@/components/ui/hex-icon";
import { tileFor } from "@/lib/brand-tiles";
import { DIMENSIONS_META, driveToCareerPath } from "@/lib/dimension-styles";
import { useShouldAnimate } from "@/lib/motion/useShouldAnimate";
import { markTitle } from "@/lib/title-emphasis";
import type { LearningUnitDetail } from "@/lib/types";
import { cn } from "@/lib/utils";

function fmtDuration(sec: number | null): string | null {
  if (!sec || sec <= 0) return null;
  const min = Math.round(sec / 60);
  return `~${min} min`;
}

/** Qué está por pasar cuando se toca el CTA. */
export type OpeningMode = "start" | "resume" | "review";

const CTA_LABEL: Record<OpeningMode, string> = {
  start: "Empezar",
  resume: "Continuar",
  review: "Repasar",
};

const EYEBROW_NOTE: Record<OpeningMode, string | null> = {
  start: null,
  resume: "Seguí donde lo dejaste",
  review: "Ya lo completaste — repasarlo no cambia tu progreso",
};

/**
 * Pantalla de apertura de una unit (UR-04): pieza ancla del mosaico, título en display
 * y los pasos reales de la unit (cantidad y orden varían). Reduced-motion → sin animación.
 *
 * Es también el punto donde el usuario decide crear su attempt o repasarlo: el
 * `onStart` del caller es quien llama al backend, nunca el montaje.
 */
export function UnitOpeningScreen({
  unit,
  onStart,
  mode = "start",
  busy = false,
  progress,
}: {
  unit: LearningUnitDetail;
  onStart: () => void;
  mode?: OpeningMode;
  /** CTA deshabilitado mientras se crea el attempt. */
  busy?: boolean;
  /** Bloques completados / totales — solo tiene sentido en "resume". */
  progress?: { completed: number; total: number };
}) {
  const shouldAnimate = useShouldAnimate();
  const careerPath = driveToCareerPath(unit.dimension_code);
  const dimensionName = DIMENSIONS_META.find((p) => p.id === careerPath)?.name ?? "";
  const duration = fmtDuration(unit.estimated_duration_seconds);
  const steps = unit.blocks.length;
  const eyebrow = [dimensionName, unit.level_code, unit.unit_number != null ? `Unidad ${unit.unit_number}` : null]
    .filter(Boolean)
    .join(" · ");
  const note = EYEBROW_NOTE[mode];

  return (
    <div className="fixed inset-0 z-50">
      <UnitStage theme="light" dimensionCode={unit.dimension_code}>
        <motion.div
          initial={shouldAnimate ? { opacity: 0 } : false}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.4 }}
          className="flex h-full flex-col pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]"
        >
          <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
            <div className="mx-auto my-auto flex w-full max-w-xl flex-col gap-5 px-6 py-8">
              <div className="flex items-end gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- SVG decorativo local */}
                <img
                  src={tileFor(unit.slug)}
                  alt=""
                  width={96}
                  height={96}
                  className="h-24 w-24 rounded-[12px] object-cover shadow-md"
                />
                <HexIcon pillar={careerPath} size={40} alt="" />
              </div>
              <div className="flex items-center gap-2">
                <MotifDots size={9} gap={5} />
                <Eyebrow className="text-link">{eyebrow}</Eyebrow>
              </div>
              <h1 className="font-display text-[clamp(2.25rem,11.5vw,2.875rem)] uppercase leading-[1.02] tracking-[-0.01em] text-fg">
                <AccentText accentClassName="text-hg-orange">{markTitle(unit.title, unit.title_emphasis)}</AccentText>
              </h1>
              {note && <p className="font-sans text-lg leading-[1.55] text-fg-muted">{note}</p>}

              <section aria-labelledby="unit-steps" className={cn(GLASS_SURFACE, "flex flex-col gap-3 p-5")}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <h2 id="unit-steps" className="font-heading text-base font-semibold text-fg">
                    En esta unidad
                  </h2>
                  <p className="font-sans text-sm text-fg-muted">
                    {progress
                      ? `${progress.completed} de ${progress.total} pasos`
                      : `${steps} ${steps === 1 ? "paso" : "pasos"}`}
                    {duration ? ` · ${duration}` : ""}
                  </p>
                </div>
                <ol className="grid grid-cols-2 gap-x-4 gap-y-2">
                  {unit.blocks.map((b, i) => (
                    <li key={b.id} className="flex items-baseline gap-2 font-sans text-sm text-fg">
                      <span className="font-semibold tabular-nums text-link">{i + 1}</span>
                      {blockLabel(b)}
                    </li>
                  ))}
                </ol>
              </section>
            </div>
          </div>
          <div className="mx-auto w-full max-w-xl px-6 pb-6 pt-2">
            <Button size="lg" onClick={onStart} disabled={busy} className="h-[52px] w-full">
              {busy ? "Abriendo…" : CTA_LABEL[mode]}
            </Button>
          </div>
        </motion.div>
      </UnitStage>
    </div>
  );
}
