/**
 * Estilos ESTÁTICOS de las plantillas sociales: tone → fondo/tinta, accent →
 * color de énfasis, format → aspect-ratio. Todo son mapas de strings literales
 * (nunca `bg-${tone}` dinámico) para que el purge de Tailwind los vea.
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

import { resolveTextTemplate, type TextTemplate } from "./registry";

export type QuoteMarkTone = "orange" | "amber" | "green" | "gold";
export type PencilTone = "sage" | "green" | "orange" | "amber" | "gold";

// ─────────────────────────── tone → fondo/tinta ───────────────────────────
//
// UR-01: `tone` ya no elige un fondo plano, elige tema y luz del escenario
// (`stage/registers.ts` · `stageFor`). El contrato del backend no cambia:
//   cream     → claro
//   charcoal  → oscuro (registro pausa)
//   green     → oscuro, con el blob A en verde de marca reforzado
//   dimension → claro, con el blob A de la dimensión reforzado

export interface ToneClasses {
  bg: string;
  fg: string;
  muted: string;
  /** Variante de `MarkdownBody` para este fondo. */
  md: MarkdownVariant;
  /** ¿Fondo oscuro? (define el par de accent usado). */
  dark: boolean;
}

const TONE: Record<Exclude<PresentationTone, "dimension">, ToneClasses> = {
  cream: { bg: "bg-hg-cream", fg: "text-hg-ink", muted: "text-hg-olive-gray", md: "onLight", dark: false },
  green: { bg: "bg-hg-green", fg: "text-hg-cream", muted: "text-hg-cream/80", md: "onDark", dark: true },
  charcoal: { bg: "bg-hg-charcoal", fg: "text-hg-cream", muted: "text-hg-cream/70", md: "onDark", dark: true },
};

// Tono `dimension`: fondo = accent del pilar. Tinta clara u oscura según el
// contraste del hue (sage/gold/amber/orange → ink; green/slate → cream).
const DIMENSION_TONE_INK: Record<string, "ink" | "cream"> = {
  P1: "ink",
  P2: "ink",
  P3: "cream",
  P4: "ink",
  P5: "cream",
  P6: "ink",
};

function dimensionTone(careerPath: string): ToneClasses {
  const ds = dimensionStyle(careerPath);
  return DIMENSION_TONE_INK[careerPath] === "cream"
    ? { bg: ds.bg, fg: "text-hg-cream", muted: "text-hg-cream/80", md: "onDark", dark: true }
    : { bg: ds.bg, fg: "text-hg-ink", muted: "text-hg-ink/75", md: "onLight", dark: false };
}

// ─────────────────────────── accent ───────────────────────────

export interface AccentClasses {
  /** Color de texto de énfasis (número stat, QuoteMark, números de paso). */
  text: string;
  /** Fondo de énfasis (badges, dot del eyebrow). */
  bg: string;
  /** Tinta legible SOBRE `bg`. */
  onBg: string;
  quote: QuoteMarkTone;
  pencil: PencilTone;
}

const ACCENT_FIXED: Record<Exclude<PresentationAccent, "auto">, { light: AccentClasses; dark: AccentClasses }> = {
  green: {
    light: { text: "text-hg-green", bg: "bg-hg-green", onBg: "text-hg-cream", quote: "green", pencil: "green" },
    dark: { text: "text-hg-sage", bg: "bg-hg-sage", onBg: "text-hg-ink", quote: "green", pencil: "sage" },
  },
  amber: {
    light: { text: "text-hg-amber-600", bg: "bg-hg-amber", onBg: "text-hg-ink", quote: "amber", pencil: "amber" },
    dark: { text: "text-hg-amber", bg: "bg-hg-amber", onBg: "text-hg-ink", quote: "amber", pencil: "amber" },
  },
  // `orange` = riesgo/alerta (spec): no se usa como default en ningún tono.
  orange: {
    light: { text: "text-hg-orange-700", bg: "bg-hg-orange", onBg: "text-hg-ink", quote: "orange", pencil: "orange" },
    dark: { text: "text-hg-orange", bg: "bg-hg-orange", onBg: "text-hg-ink", quote: "orange", pencil: "orange" },
  },
};

const PILLAR_QUOTE_TONE: Record<string, QuoteMarkTone> = {
  P1: "orange",
  P2: "gold",
  P3: "green",
  P4: "green",
  P5: "green",
  P6: "amber",
};
const PILLAR_PENCIL_TONE: Record<string, PencilTone> = {
  P1: "orange",
  P2: "gold",
  P3: "green",
  P4: "sage",
  P5: "sage",
  P6: "amber",
};

function accentFor(accent: PresentationAccent, tone: PresentationTone, t: ToneClasses, careerPath: string): AccentClasses {
  if (accent !== "auto") return ACCENT_FIXED[accent][t.dark ? "dark" : "light"];
  // auto = pilar. Sobre fondo cream usa el hue de la dimensión; sobre verde/
  // charcoal (donde el hue de algunas dimensiones no se ve) usa ámbar, como el
  // "+34%" del social kit; sobre `dimension` el fondo YA es el hue → tinta.
  if (tone === "cream") {
    const ds = dimensionStyle(careerPath);
    return {
      text: ds.text,
      bg: ds.bg,
      onBg: DIMENSION_TONE_INK[careerPath] === "cream" ? "text-hg-cream" : "text-hg-ink",
      quote: PILLAR_QUOTE_TONE[careerPath] ?? "green",
      pencil: PILLAR_PENCIL_TONE[careerPath] ?? "sage",
    };
  }
  if (tone === "dimension") {
    return t.dark
      ? { text: "text-hg-cream", bg: "bg-hg-cream", onBg: "text-hg-ink", quote: "gold", pencil: "sage" }
      : { text: "text-hg-ink", bg: "bg-hg-ink", onBg: "text-hg-cream", quote: "orange", pencil: "green" };
  }
  return ACCENT_FIXED.amber.dark;
}

// ─────────────────────────── motif / emphasis ───────────────────────────

/** Motivo de marca por defecto de cada plantilla (si el autor no fija `motif`). */
const DEFAULT_MOTIF: Record<TextTemplate, PresentationMotif> = {
  editorial: "mosaic",
  stat: "none",
  quote: "quote",
  tip: "none",
  steps: "none", // `pencil` es opt-in: el aro con el mismo hue del badge se lee como mancha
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
    stat: "text-[length:clamp(3.5rem,min(19cqmin,14cqh),7rem)]",
    headline: "text-[length:clamp(1.6rem,min(9.5cqmin,7.2cqh),3.5rem)]",
    body: "font-sans text-[length:clamp(1rem,min(4.6cqmin,3.4cqh),1.5rem)]",
    quoteMark: "w-[clamp(3rem,min(17cqmin,12cqh),6rem)]",
    hex: "w-[clamp(4.5rem,min(21cqmin,15cqh),7.5rem)]",
  },
  bold: {
    stat: "text-[length:clamp(4rem,min(23cqmin,17cqh),8.5rem)]",
    headline: "text-[length:clamp(1.9rem,min(11.5cqmin,8.6cqh),4.25rem)]",
    body: "font-sans text-[length:clamp(1.05rem,min(5cqmin,3.7cqh),1.75rem)]",
    quoteMark: "w-[clamp(3.5rem,min(21cqmin,15cqh),7.5rem)]",
    hex: "w-[clamp(5.5rem,min(26cqmin,19cqh),9rem)]",
  },
} satisfies Record<
  EmphasisLevel,
  { stat: string; headline: string; body: string; quoteMark: string; hex: string }
>;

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
  t: ToneClasses;
  accent: AccentClasses;
}

/**
 * Junta tags del bloque + contexto (dimensión y `narrative_tone` de la unit) en
 * un objeto listo para renderizar. `emphasis_level` explícito gana; si no, un
 * `narrative_tone` "active" sube el énfasis a `bold` y el resto queda `calm`.
 *
 * `template_theme` (classic|glass) del spec §4.D no se lee: la app ya es
 * siempre glass y las piezas sociales usan la paleta fija de marca (classic).
 */
export function resolvePresentation(
  block: TextBlock,
  ctx: { dimensionCode?: string; narrativeTone?: NarrativeTone | null },
): ResolvedPresentation {
  const p = block.presentation ?? {};
  const template = resolveTextTemplate(block);
  const careerPath = dimensionBaseCode(driveToCareerPath(ctx.dimensionCode));
  const tone = p.tone ?? "cream";
  const t = tone === "dimension" ? dimensionTone(careerPath) : TONE[tone];
  return {
    template,
    format: p.format ?? "story",
    tone,
    motif: p.motif ?? DEFAULT_MOTIF[template],
    emphasis: p.emphasis_level ?? (ctx.narrativeTone === "active" ? "bold" : "calm"),
    careerPath,
    dimensionName: (dimensionByCode(ctx.dimensionCode) ?? dimensionByCareerPath(careerPath))?.short,
    t,
    accent: accentFor(p.accent ?? "auto", tone, t, careerPath),
  };
}
