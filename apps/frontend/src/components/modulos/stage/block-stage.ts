import { hasPresentation } from "@/components/modulos/templates/registry";
import { resolvePresentation } from "@/components/modulos/templates/style";
import { unitsV3Look } from "@/lib/flags";
import type { Block, LearningUnitDetail } from "@/lib/types";

import { registerFor, stageFor, type StageBoost, type StageTheme } from "./registers";

/**
 * Escenario con el que el player envuelve un bloque, o `null` si va con el look
 * clásico: bloque de texto sin tags con el flag apagado. Quiz, reflexión y video
 * usan el escenario cuando la unit ya tiene pantallas nuevas.
 */
export function blockStage(
  unit: Pick<LearningUnitDetail, "blocks" | "dimension_code" | "narrative_tone">,
  block: Block,
): { theme: StageTheme; boost: StageBoost } | null {
  // Las dinámicas no tienen look clásico: siempre van sobre el escenario.
  if ("config" in block) return stageFor(registerFor(block));
  const v3 = unitsV3Look();
  if ("variant" in block) {
    if (!v3 && !hasPresentation(block)) return null;
    const p = resolvePresentation(block, { dimensionCode: unit.dimension_code, narrativeTone: unit.narrative_tone });
    return { theme: p.theme, boost: p.boost };
  }
  if (!v3 && !unit.blocks.some(hasPresentation)) return null;
  return stageFor(registerFor(block));
}
