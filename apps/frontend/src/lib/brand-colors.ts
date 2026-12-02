/**
 * Único origen de colores en JS. Espeja los tokens de `app/globals.css` (un test
 * compara ambos: `src/test/design-tokens.test.ts`).
 *
 * Usarlo SOLO donde no alcanzan las clases ni las CSS vars: atributos SVG, Recharts,
 * el badge kit, metadata. En componentes normales van las clases de Tailwind.
 */

/** Paleta de marca. Cada clave corresponde a una var `--hg-*` (ver `BRAND_CSS_VAR`). */
export const BRAND = {
  green: "#4a7a54",
  green700: "#3c6444",
  green300: "#6fa37a",
  green100: "#e3ebdf",
  amber: "#e8a030",
  amber600: "#ce8a1f",
  amber800: "#8f5a0c",
  orange: "#e8530a",
  orange700: "#c4440a",
  gold: "#c8a76e",
  gold800: "#7d6232",
  sage: "#a8c4a0",
  ink: "#1a1a1a",
  charcoal: "#2a2826",
  slate: "#2c3e50",
  slate300: "#7f9bb8",
  oliveGray: "#6b7061",
  gray: "#8e8e8e",
  cream: "#faf3e8",
  linen: "#f0ede6",
  white: "#ffffff",
} as const;

export const BRAND_CSS_VAR: Record<keyof typeof BRAND, string> = {
  green: "--hg-green",
  green700: "--hg-green-700",
  green300: "--hg-green-300",
  green100: "--hg-green-100",
  amber: "--hg-amber",
  amber600: "--hg-amber-600",
  amber800: "--hg-amber-800",
  orange: "--hg-orange",
  orange700: "--hg-orange-700",
  gold: "--hg-gold",
  gold800: "--hg-gold-800",
  sage: "--hg-sage",
  ink: "--hg-ink",
  charcoal: "--hg-charcoal",
  slate: "--hg-slate",
  slate300: "--hg-slate-300",
  oliveGray: "--hg-olive-gray",
  gray: "--hg-gray",
  cream: "--hg-cream",
  linen: "--hg-linen",
  white: "--hg-white",
};

/** Tokens semánticos que participan de los pares de contraste, por tema. Clave = CSS var. */
export const THEME_TOKENS = {
  light: {
    "--text-strong": BRAND.ink,
    "--text-body": BRAND.oliveGray,
    "--text-link": "#3c6444",
    "--text-accent": "#c4440a",
    "--on-primary": "#ffffff",
    "--surface-page": BRAND.cream,
    "--focus-ring": "#2a2826",
    "--danger-fill": "#b83a1a",
    "--color-success": "#3c6444",
    "--color-success-bg": BRAND.green100,
    "--color-warning": "#8f5a0c",
    "--color-warning-bg": "#fbe9cc",
    "--color-danger": "#b83a1a",
    "--color-danger-bg": "#fce3dc",
    "--color-info": BRAND.slate,
    "--color-info-bg": "#dce3eb",
    "--dim-carrera-ink": "#c4440a",
    "--dim-proposito-ink": "#7d6232",
    "--dim-relaciones-ink": "#3c6444",
    "--dim-salud-ink": "#4f6a46",
    "--dim-paz-ink": "#2c3e50",
    "--dim-estabilidad-ink": "#8f5a0c",
  },
  dark: {
    "--text-strong": BRAND.cream,
    "--text-body": "#b3b0a8",
    "--text-link": "#a8c4a0",
    "--text-accent": "#e8530a",
    "--on-primary": "#ffffff",
    "--surface-page": "#1a1816",
    "--focus-ring": "#faf3e8",
    "--danger-fill": "#b83a1a",
    "--color-success": "#a8c4a0",
    "--color-success-bg": "rgba(74, 122, 84, 0.22)",
    "--color-warning": "#e8a030",
    "--color-warning-bg": "rgba(232, 160, 48, 0.18)",
    "--color-danger": "#e58060",
    "--color-danger-bg": "rgba(184, 58, 26, 0.22)",
    "--color-info": "#7f9bb8",
    "--color-info-bg": "rgba(127, 155, 184, 0.18)",
    "--dim-carrera-ink": "#e8530a",
    "--dim-proposito-ink": "#c8a76e",
    "--dim-relaciones-ink": "#6fa37a",
    "--dim-salud-ink": "#a8c4a0",
    "--dim-paz-ink": "#7f9bb8",
    "--dim-estabilidad-ink": "#e8a030",
  },
} as const;

export type DimensionPathCode = "P1" | "P2" | "P3" | "P4" | "P5" | "P6";

/** Hue de cada dimensión (relleno): radar, anillos, badge kit. */
export const DIMENSION_HEX: Record<DimensionPathCode, string> = {
  P1: BRAND.orange,
  P2: BRAND.gold,
  P3: BRAND.green,
  P4: BRAND.sage,
  P5: BRAND.slate,
  P6: BRAND.amber,
};

/** Las 6 dimensiones en orden para marketing. P5 usa pizarra 300: se ve en claro y oscuro. */
export const DIM_COLORS = [
  BRAND.orange,
  BRAND.gold,
  BRAND.green,
  BRAND.sage,
  BRAND.slate300,
  BRAND.amber,
] as const;

/** Filete/gradiente horizontal de las 6 dimensiones. */
export const DIM_GRADIENT = `linear-gradient(90deg, ${DIM_COLORS.join(", ")})`;

/** Acento por rol en /plataforma, en el orden de `roleIndex`: colaborador, líder, RRHH. */
export const ROLE_COLORS = [BRAND.sage, BRAND.amber, "#f3a57c"] as const;

/** Colores de gráficos sin token de marca propio. */
export const CHART = {
  danger: "#b83a1a",
  greenMid: "#5e8a66",
  neutralOnDark: "#b3b0a8",
  gridLight: "rgba(26,26,26,0.12)",
  gridDark: "rgba(250,243,232,0.22)",
} as const;

/** "#rrggbb" → "r,g,b" (para rgba(var(--glow), a)). */
export function hexToRgbTriplet(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255},${(n >> 8) & 255},${n & 255}`;
}
