import { resolveTextTemplate, type TextTemplate } from "@/components/modulos/templates/registry";
import { unitsV3Look } from "@/lib/flags";
import type { Block } from "@/lib/types";

import { hasPresentation } from "../templates/registry";

export const BLOCK_TYPE_LABEL: Record<Block["block_type"], string> = {
  video_intro: "Video",
  video_teaching: "Video",
  video_closing: "Video",
  text_context: "Contexto",
  text_evidence: "Evidencia",
  text_solution: "Solución",
  text_reflection: "Práctica",
  quiz_recall: "Quiz",
  reflection_write: "Reflexión",
  commitment: "Compromiso",
  predict_reveal: "Predicción",
  scenario: "Situación",
  sort_cards: "Clasificá",
  reframe: "Reescribí",
  dialogue: "Conversación",
  perspective: "Otra mirada",
  spectrum: "Dónde estás",
  teach_back: "En tus palabras",
  respiro: "Respiro",
  game: "Mini juego",
};

const TEMPLATE_LABEL: Partial<Record<TextTemplate, string>> = {
  stat: "El dato",
  quote: "La cita",
  steps: "Paso a paso",
};

/** Nombre de un paso: por plantilla si el bloque la usa; si no, por tipo. */
export function blockLabel(block: Block): string {
  const isText = block.block_type.startsWith("text_") && block.block_type !== "text_reflection";
  if (isText && "variant" in block && (hasPresentation(block) || unitsV3Look())) {
    const label = TEMPLATE_LABEL[resolveTextTemplate(block)];
    if (label) return label;
  }
  return BLOCK_TYPE_LABEL[block.block_type] ?? block.block_type;
}
