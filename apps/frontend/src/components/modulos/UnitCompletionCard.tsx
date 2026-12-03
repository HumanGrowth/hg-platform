"use client";

import type { Route } from "next";
import Link from "next/link";
import * as React from "react";

import { ContentFeedback } from "@/components/modulos/ContentFeedback";
import { SegmentedProgress } from "@/components/modulos/SegmentedProgress";
import { AccentText } from "@/components/modulos/stage/AccentText";
import { UnitStage } from "@/components/modulos/stage/UnitStage";
import { AISoonBadge } from "@/components/shared/AISoonBadge";
import { HugieOrb } from "@/components/shared/HugieOrb";
import { buttonVariants } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { apiGetMyPath } from "@/lib/api";
import { useAuthStore } from "@/lib/auth-store";
import { fillClosingMessage } from "@/lib/closing-message";
import { DIMENSIONS_META, driveToCareerPath } from "@/lib/dimension-styles";
import { getCopy, type Lang } from "@/lib/i18n";
import { unitCanonicalPath } from "@/lib/modulos";
import type { LearningUnitAttempt, LearningUnitDetail, PathStep } from "@/lib/types";
import { cn } from "@/lib/utils";

export interface UnitCompletionCardProps {
  unit: LearningUnitDetail;
  attempt: LearningUnitAttempt;
  /** Preview del mentor: sin feedback (no hay intento real que lo respalde). */
  preview?: boolean;
  lang?: Lang;
}

/**
 * Cierre de una unit (UR-06): Hugie se despide con el texto que escribió el equipo
 * (`closing_message`; nunca generado con AI) y se puede opinar sobre el contenido. Nada
 * es obligatorio y nada avanza solo (B-07: la persona decide cuándo seguir).
 *
 * "Siguiente unidad" se resuelve con `GET /me/path` — el MISMO motor que Mi Ruta y el
 * launcher de Módulos — para que los tres coincidan siempre en cuál es "el siguiente".
 */
export function UnitCompletionCard({ unit, attempt, preview = false, lang }: UnitCompletionCardProps) {
  const c = getCopy(lang).unitClosing;
  const fullName = useAuthStore((s) => s.user?.full_name);
  // undefined = resolviendo · null = no hay siguiente (o falló el motor).
  const [nextStep, setNextStep] = React.useState<PathStep | null | undefined>(undefined);

  React.useEffect(() => {
    let active = true;
    apiGetMyPath()
      .then((path) => active && setNextStep(path.next_step))
      .catch(() => active && setNextStep(null));
    return () => {
      active = false;
    };
  }, [unit.slug]);

  const dimension = DIMENSIONS_META.find((d) => d.id === driveToCareerPath(unit.dimension_code))?.name;
  const eyebrow = [
    unit.unit_number != null ? c.unitDone.replace("{n}", String(unit.unit_number)) : c.unitDoneNoNumber,
    dimension,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <UnitStage theme="light" dimensionCode={unit.dimension_code}>
      <div className="flex h-full flex-col overflow-y-auto pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex w-full max-w-xl flex-1 flex-col gap-5 px-5 py-5">
          <SegmentedProgress
            blocks={unit.blocks}
            blockProgress={attempt.block_progress}
            currentIndex={unit.blocks.length}
          />
          <Eyebrow className="text-center">{c.done}</Eyebrow>

          <div className="my-auto flex flex-col gap-5">
            <div className="flex items-center gap-4">
              <HugieOrb state="celebrando" size={72} label={c.hugieLabel} className="shrink-0" />
              <div className="flex min-w-0 flex-col gap-1">
                <h1 className="font-heading text-base font-semibold text-fg">Hugie</h1>
                <Eyebrow className="text-link">{eyebrow}</Eyebrow>
              </div>
            </div>
            <p className="font-heading text-[17px] font-medium leading-[1.45] text-fg">
              <AccentText accentClassName="text-accent">
                {fillClosingMessage(unit.closing_message || c.fallbackMessage, fullName)}
              </AccentText>
            </p>
            <AISoonBadge variant="inline" label={c.aiSoon} dimensionCode={unit.dimension_code} />
            {!preview && <ContentFeedback unitId={unit.id} lang={lang} />}
          </div>

          <div className="flex flex-col items-center gap-1">
            {nextStep && (
              <Link href={unitCanonicalPath(nextStep)} className={cn(buttonVariants({ size: "lg" }), "h-[52px] w-full")}>
                {c.next}
              </Link>
            )}
            <Link
              href={"/path" as Route}
              className={
                nextStep === null
                  ? cn(buttonVariants({ size: "lg" }), "h-[52px] w-full")
                  : "flex min-h-11 items-center rounded-md px-3 font-sans text-sm font-semibold text-link hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus"
              }
            >
              {c.backToPath}
            </Link>
          </div>
        </div>
      </div>
    </UnitStage>
  );
}
