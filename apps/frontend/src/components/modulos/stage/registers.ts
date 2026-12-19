/**
 * Registros de pantalla de una unit (UR-01). El material le dice a la persona qué
 * hacer: `aire` = leer · `dato` = recordar una cifra · `vidrio` = tocar, elegir,
 * escribir · `pausa` = pensar. Funciones puras, sin React.
 */
import type { ResolvedPresentation } from "@/components/modulos/templates/style";
import type { Block, PresentationTone } from "@/lib/types";

export type UnitRegister = "aire" | "dato" | "vidrio" | "pausa";
export type StageTheme = "light" | "dark";
/** Qué blob se refuerza: el de la dimensión, el verde de marca o ninguno. */
export type StageBoost = "none" | "dimension" | "green";

/** Registro de un bloque. `presentation` solo aplica a los bloques de texto. */
export function registerFor(
  block: Block,
  presentation?: Pick<ResolvedPresentation, "template" | "tone"> | null,
): UnitRegister {
  switch (block.block_type) {
    case "quiz_recall":
    case "reflection_write":
    case "text_reflection": // checklist de práctica: se toca
      return "vidrio";
    case "video_intro":
    case "video_teaching":
    case "video_closing":
      return "aire"; // el video trae su propio marco; el escenario solo lo acompaña
    case "respiro":
      return "pausa";
    default:
      break;
  }
  if ("config" in block) return "vidrio"; // dinámicas: se tocan
  if (presentation?.template === "quote") return "pausa";
  if (presentation?.template === "stat") return "dato";
  // Recap: palabras para recordar (dato); en oscuro es la versión pausa.
  if (presentation?.template === "recap") return presentation.tone === "charcoal" ? "pausa" : "dato";
  return presentation?.tone === "charcoal" ? "pausa" : "aire";
}

/**
 * Compatibilidad del `presentation.tone` existente: elige tema y luz del escenario,
 * nunca un color de fondo plano. `pausa` siempre es oscuro.
 */
export function stageFor(
  register: UnitRegister,
  tone: PresentationTone = "cream",
): { theme: StageTheme; boost: StageBoost } {
  const theme: StageTheme = register === "pausa" || tone === "charcoal" || tone === "green" ? "dark" : "light";
  const boost: StageBoost = tone === "green" ? "green" : tone === "dimension" ? "dimension" : "none";
  return { theme, boost };
}
