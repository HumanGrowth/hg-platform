import { resolvePresentation } from "@/components/modulos/templates/style";
import type { Block, LearningUnitDetail } from "@/lib/types";

import { registerFor, stageFor, type StageBoost, type StageTheme } from "./registers";

/** Escenario con el que el player envuelve un bloque: tema y luz según su registro. */
export function blockStage(
  unit: Pick<LearningUnitDetail, "blocks" | "dimension_code" | "narrative_tone">,
  block: Block,
): { theme: StageTheme; boost: StageBoost } {
  if ("variant" in block) {
    const p = resolvePresentation(block, { dimensionCode: unit.dimension_code, narrativeTone: unit.narrative_tone });
    return { theme: p.theme, boost: p.boost };
  }
  return stageFor(registerFor(block));
}
