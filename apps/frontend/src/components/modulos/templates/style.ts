/**
 * Estilos ESTÁTICOS de las plantillas sociales: tone → tema del escenario, accent →
 * color de énfasis. Todo son mapas de strings literales
 * (nunca clases armadas en runtime) para que el purge de Tailwind los vea.
 *
 * El accent por dimensión sale del registro canónico (`lib/dimensions.ts` +
 * `lib/dimension-styles.ts`), igual que badges y glass.
 */
import { dimensionByCareerPath, dimensionByCode } from "@/lib/dimensions";
import { dimensionBaseCode, dimensionStyle, driveToCareerPath } from "@/lib/dimension-styles";
import type {
  EmphasisLevel,
  NarrativeTone,
  PresentationAccent,
  PresentationFormat,
  PresentationMotif,
  PresentationTone,
  TextBlock,
} from "@/lib/types";

import type { MarkdownVariant } from "@/components/modulos/blocks/MarkdownBody";

import { registerFor, stageFor, type StageBoost, type StageTheme, type UnitRegister } from "../stage/registers";

import { hasPresentation, resolveTextTemplate, type TextTemplate } from "./registry";

export type QuoteMarkTone = "orange" | "amber" | "green" | "gold";
export type PencilTone = "sage" | "green" | "orange" | "amber" | "gold";

// ─────────────────────────── tone → tema del escenario ───────────────────────────
//
// UR-01: `tone` ya no elige un fondo plano, elige tema y luz del escenario
// (`stage/registers.ts` · `stageFor`). El contrato del backend no cambia:
//   cream     → claro
//   charcoal  → oscuro (registro pausa)
//   green     → oscuro, con el blob A en verde de marca reforzado
//   dimension → claro, con el blob A de la dimensión reforzado

export interface ToneClasses {
  fg: string;
  muted: string;
  /** Variante de `MarkdownBody` para este tema. */
  md: MarkdownVariant;
  dark: boolean;
}

// Tokens del tema: los resuelve el `data-theme` que fija `UnitStage`.
const TONE: Record<StageTheme, ToneClasses> = {
  light: { fg: "text-fg", muted: "text-fg-muted", md: "onLight", dark: false },
  dark: { fg: "text-fg", muted: "text-fg-muted", md: "onDark", dark: true },
};

// ─────────────────────────── accent ───────────────────────────

export interface AccentClasses {
  /** Color de la cifra grande (≥ 24 px). En texto chico va `text-accent`. */
  text: string;
  quote: QuoteMarkTone;
  pencil: PencilTone;
}

const ACCENT_FIXED: Record<Exclude<PresentationAccent, "auto">, { light: AccentClasses; dark: AccentClasses }> = {
  green: {
    light: { text: "text-link", quote: "green", pencil: "green" },
    dark: { text: "text-link", quote: "green", pencil: "sage" },
  },
  // Ámbar nunca es texto sobre crema: en claro usa su ink.
  amber: {
    light: { text: "text-dimension-ink-p6", quote: "amber", pencil: "amber" },
    dark: { text: "text-hg-amber", quote: "amber", pencil: "amber" },
  },
  orange: {
    light: { text: "text-hg-orange-700", quote: "orange", pencil: "orange" },
    dark: { text: "text-hg-orange", quote: "orange", pencil: "orange" },
  },
};

const PILLAR_PENCIL_TONE: Record<string, PencilTone> = {
  P1: "orange",
  P2: "gold",
  P3: "green",
  P4: "sage",
  P5: "sage",
  P6: "amber",
};

function accentFor(accent: PresentationAccent, dark: boolean, careerPath: string): AccentClasses {
  if (accent !== "auto") return ACCENT_FIXED[accent][dark ? "dark" : "light"];
  // auto = ink de la dimensión; las comillas del registro pausa son ámbar.
  return {
    text: dimensionStyle(careerPath).text,
    quote: "amber",
    pencil: PILLAR_PENCIL_TONE[careerPath] ?? "sage",
  };
}

// ─────────────────────────── motif / emphasis ───────────────────────────

/** Motivo de marca por defecto de cada plantilla (si el autor no fija `motif`). */
const DEFAULT_MOTIF: Record<TextTemplate, PresentationMotif> = {
  editorial: "none", // el mosaico solo va como pieza ancla (apertura), nunca como banda
  stat: "none",
  quote: "quote",
  tip: "none",
  steps: "none", // `pencil` es opt-in: el aro con el mismo hue del badge se lee como mancha
  contrast: "none",
  recap: "none",
  model: "none",
};

/**
 * Escalas por énfasis — FLUIDAS: se miden contra el MARCO (`cqmin` = 1% de su lado
 * menor, el marco es `container-type: size`), no contra el viewport. Así un mismo
 * bloque se ve bien en un teléfono, en una columna de desktop con sidebar o a
 * pantalla completa, y el tamaño lo dicta el display, no el JSON.
 *
 * `length:` desambigua el tamaño de fuente para tailwind-merge (sin él, un
 * `text-[clamp(...)]` se confunde con un color y pisa a `text-hg-cream`).
 * Clases estáticas: cada string completo está literal acá (purge de Tailwind).
 */
export const EMPHASIS = {
  calm: {
    headline: "text-[length:clamp(1.6rem,min(9.5cqmin,7.2cqh),3.5rem)]",
    body: "font-sans text-[length:clamp(1rem,min(4.2cqmin,3.2cqh),1.4rem)]",
    quoteMark: "w-[clamp(3rem,min(17cqmin,12cqh),6rem)]",
    hex: "w-[clamp(4.5rem,min(21cqmin,15cqh),7.5rem)]",
  },
  bold: {
    headline: "text-[length:clamp(1.9rem,min(11.5cqmin,8.6cqh),4.25rem)]",
    body: "font-sans text-[length:clamp(1.05rem,min(4.6cqmin,3.5cqh),1.6rem)]",
    quoteMark: "w-[clamp(3.5rem,min(21cqmin,15cqh),7.5rem)]",
    hex: "w-[clamp(5.5rem,min(26cqmin,19cqh),9rem)]",
  },
} satisfies Record<
  EmphasisLevel,
  { headline: string; body: string; quoteMark: string; hex: string }
>;

/** Cifra del registro `dato`: ≈ 150 px en un marco de 405 px; baja si el valor es largo
 * ("3 de cada 4") para que entre en una línea. */
export function statSizeClass(value: string, landscape = false): string {
  const n = value.trim().length;
  // Apaisado: la cifra comparte el ancho con el texto (columna 5/12), escala menor.
  if (landscape) {
    if (n <= 4) return "text-[length:clamp(3.5rem,min(20cqmin,22cqw),9rem)]";
    if (n <= 7) return "text-[length:clamp(2.75rem,min(13cqmin,13cqw),6rem)]";
    return "text-[length:clamp(2rem,min(9cqmin,9cqw),4.5rem)]";
  }
  if (n <= 4) return "text-[length:clamp(5rem,min(37cqmin,28cqh),12rem)]";
  if (n <= 7) return "text-[length:clamp(3.75rem,min(22cqmin,18cqh),8rem)]";
  return "text-[length:clamp(2.5rem,min(14cqmin,12cqh),5.5rem)]";
}

// ─────────────────────────── resolución ───────────────────────────

export interface ResolvedPresentation {
  template: TextTemplate;
  /** Tag del autor. En la app NO define el marco (lo define el display); se
   * conserva para la exportación a tamaño social (post 1:1 / story 9:16). */
  format: PresentationFormat;
  tone: PresentationTone;
  motif: PresentationMotif;
  emphasis: EmphasisLevel;
  /** Career-path del DS (P1..P6) de la dimensión de la unit. */
  careerPath: string;
  /** Nombre corto de la dimensión (para aria/alt) o undefined. */
  dimensionName: string | undefined;
  /** Bloque SIN tags: conserva lo que hacía el look clásico (checks persistentes y
   * cita completa con nivel de evidencia y link). */
  untagged: boolean;
  /** Registro de pantalla y escenario (UR-01). */
  register: UnitRegister;
  theme: StageTheme;
  boost: StageBoost;
  t: ToneClasses;
  accent: AccentClasses;
}

/**
 * Junta tags del bloque + contexto (dimensión y `narrative_tone` de la unit) en
 * un objeto listo para renderizar. `emphasis_level` explícito gana; si no, un
 * `narrative_tone` "active" sube el énfasis a `bold` y el resto queda `calm`.
 *
 * `template_theme` (classic|glass) del spec §4.D no se lee: la app ya es
 * siempre glass.
 */
export function resolvePresentation(
  block: TextBlock,
  ctx: { dimensionCode?: string; narrativeTone?: NarrativeTone | null },
): ResolvedPresentation {
  const p = block.presentation ?? {};
  const template = resolveTextTemplate(block);
  const careerPath = dimensionBaseCode(driveToCareerPath(ctx.dimensionCode));
  const tone = p.tone ?? "cream";
  const register = registerFor(block, { template, tone });
  const { theme, boost } = stageFor(register, tone);
  return {
    template,
    format: p.format ?? "story",
    tone,
    motif: p.motif ?? DEFAULT_MOTIF[template],
    emphasis: p.emphasis_level ?? (ctx.narrativeTone === "active" ? "bold" : "calm"),
    careerPath,
    dimensionName: (dimensionByCode(ctx.dimensionCode) ?? dimensionByCareerPath(careerPath))?.short,
    untagged: !hasPresentation(block),
    register,
    theme,
    boost,
    t: TONE[theme],
    accent: accentFor(p.accent ?? "auto", theme === "dark", careerPath),
  };
}
