import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { BRAND, BRAND_CSS_VAR, DIMENSION_HEX, THEME_TOKENS } from "@/lib/brand-colors";

/**
 * Barandas del design system v1 (DSV-08):
 *  1. ningún color literal fuera de los tokens;
 *  2. `lib/brand-colors.ts` coincide con `globals.css`;
 *  3. los pares críticos cumplen WCAG AA;
 *  4. no vuelven las tipografías retiradas.
 */

const SRC = path.resolve(__dirname, "..");
const rel = (file: string) => path.relative(SRC, file).split(path.sep).join("/");

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return entry.name === "__tests__" ? [] : sourceFiles(full);
    return /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [full] : [];
  });
}

const FILES = sourceFiles(SRC);

function findAll(pattern: RegExp, allow: ReadonlySet<string> = new Set()): string[] {
  return FILES.filter((f) => !allow.has(rel(f))).flatMap((f) =>
    readFileSync(f, "utf8")
      .split("\n")
      .flatMap((line, i) => (pattern.test(line) ? [`${rel(f)}:${i + 1} → ${line.trim().slice(0, 120)}`] : [])),
  );
}

// ─────────────────────────── 1. Colores literales ───────────────────────────

/** Lista blanca. Cada excepción lleva su motivo. */
const COLOR_ALLOWLIST = new Set([
  "lib/brand-colors.ts", // el único origen de colores en JS
  "components/marketing/platform/DeviceFrames.tsx", // grises del marco: imitan hardware, no son tokens
]);

describe("sin colores literales", () => {
  it("hex, rgb()/rgba()/hsl() literales y colores arbitrarios de Tailwind", () => {
    const pattern =
      /(?<![&\w])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b|\b(?:rgb|hsl)a?\(\s*\d|-\[(?:color:)?(?:#|rgb|hsl)/i;
    const hits = findAll(pattern, COLOR_ALLOWLIST);
    expect(hits, `Usá un token (clase, CSS var o lib/brand-colors.ts):\n${hits.join("\n")}`).toEqual([]);
  });
});

describe("clases que no existen o no llegan a AA", () => {
  it("sin opacidad sobre colores definidos como CSS var (Tailwind no genera la clase)", () => {
    const hits = findAll(
      /\b(?:bg|text|border|ring|from|via|to|divide|outline|fill|stroke)-(?:primary|secondary|bg|fg|border|surface|success|warning|danger|info|tone|link|accent|focus|current|on-primary|dimension-(?:p5|ink|tint))(?:-[a-z0-9-]+)?\/[\d[]/,
    );
    expect(hits, `Usá -bg, -line o -tint:\n${hits.join("\n")}`).toEqual([]);
  });

  it("verde como texto = text-link, no text-primary", () => {
    const hits = findAll(/\btext-primary\b.*["'`]/);
    expect(hits, hits.join("\n")).toEqual([]);
  });
});

// ─────────────────────────── 2. Espejo con globals.css ───────────────────────────

const CSS = readFileSync(path.join(SRC, "app/globals.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const GLASS = readFileSync(path.join(SRC, "app/glass.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

function block(css: string, start: RegExp): Record<string, string> {
  const match = start.exec(css);
  if (!match) throw new Error(`No encontré el bloque ${start}`);
  const from = match.index + match[0].length;
  const body = css.slice(from, css.indexOf("}", from));
  return Object.fromEntries(
    [...body.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1], m[2].trim().replace(/\s+/g, " ")]),
  );
}

const ROOT = block(CSS, /:root,\s*\[data-theme="light"\]\s*\{/);
const VARS = {
  light: { ...ROOT, ...block(GLASS, /\[data-theme="light"\]\s*\{/) },
  dark: { ...ROOT, ...block(CSS, /\[data-theme="dark"\]\s*\{/), ...block(GLASS, /\[data-theme="dark"\]\s*\{/) },
};
type Theme = keyof typeof VARS;
const THEMES: Theme[] = ["light", "dark"];

/** Resuelve `var(--x)` en cadena; falla si la var no existe o se referencia a sí misma. */
function resolve(theme: Theme, name: string, seen: string[] = []): string {
  if (seen.includes(name)) throw new Error(`Ciclo de CSS vars: ${[...seen, name].join(" → ")}`);
  const value = VARS[theme][name];
  if (value === undefined) throw new Error(`${name} no está definida en ${theme}`);
  const ref = /^var\((--[\w-]+)\)$/.exec(value);
  return ref ? resolve(theme, ref[1], [...seen, name]) : value.toLowerCase();
}

describe("brand-colors.ts espeja globals.css", () => {
  it.each(Object.entries(BRAND_CSS_VAR))("BRAND.%s = %s", (key, cssVar) => {
    expect(resolve("light", cssVar)).toBe(BRAND[key as keyof typeof BRAND]);
  });

  it.each(Object.entries(DIMENSION_HEX))("DIMENSION_HEX.%s = --dimension-*", (code, hex) => {
    expect(resolve("light", `--dimension-${code.toLowerCase()}`)).toBe(hex);
  });

  it.each(THEMES)("THEME_TOKENS.%s", (theme) => {
    for (const [name, value] of Object.entries(THEME_TOKENS[theme])) {
      expect(resolve(theme, name), name).toBe(value);
    }
  });

  it.each(THEMES)("ninguna var de %s es un ciclo", (theme) => {
    for (const name of Object.keys(VARS[theme])) {
      if (/^var\(--(?!font)/.test(VARS[theme][name])) expect(() => resolve(theme, name)).not.toThrow();
    }
  });
});

// ─────────────────────────── 3. Contraste AA ───────────────────────────

type Rgb = [number, number, number];

function parse(value: string): { rgb: Rgb; alpha: number } {
  if (value.startsWith("#")) {
    const n = parseInt(value.slice(1), 16);
    return { rgb: [(n >> 16) & 255, (n >> 8) & 255, n & 255], alpha: 1 };
  }
  const [r, g, b, a = 1] = (value.match(/[\d.]+/g) ?? []).map(Number);
  return { rgb: [r, g, b], alpha: a };
}

/** Compone un color (con su alpha) sobre un fondo opaco. */
function over(value: string, base: Rgb, alphaOverride?: number): Rgb {
  const { rgb, alpha } = parse(value);
  const a = alphaOverride ?? alpha;
  return rgb.map((c, i) => c * a + base[i] * (1 - a)) as Rgb;
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((c) => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function ratio(a: Rgb, b: Rgb): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const AA_TEXT = 4.5;
const AA_LARGE = 3; // texto ≥ 24 px y controles

const INKS = ["carrera", "proposito", "relaciones", "salud", "paz", "estabilidad"].map((d) => `--dim-${d}-ink`);

describe.each(THEMES)("contraste AA · %s", (theme) => {
  const token = (name: string): Rgb => parse(resolve(theme, name)).rgb;
  const page = token("--surface-page");
  const glass = over(resolve(theme, "--glass-fill-strong"), page);

  it.each(["--text-strong", "--text-body", "--text-link", "--text-accent", ...INKS])(
    "%s sobre la página y sobre glass-fill-strong",
    (name) => {
      expect(ratio(token(name), page), "página").toBeGreaterThanOrEqual(AA_TEXT);
      expect(ratio(token(name), glass), "glass-fill-strong").toBeGreaterThanOrEqual(AA_TEXT);
    },
  );

  it.each(["--text-body", "--text-link", "--text-accent", ...INKS])("%s sobre tarjeta", (name) => {
    expect(ratio(token(name), token("--surface-card"))).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it("--text-body sobre superficie hundida", () => {
    expect(ratio(token("--text-body"), token("--surface-sunken"))).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it.each(["success", "warning", "danger", "info"])("badge %s", (name) => {
    for (const base of [page, token("--surface-card")]) {
      const bg = over(resolve(theme, `--color-${name}-bg`), base);
      expect(ratio(token(`--color-${name}`), bg)).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  it.each(INKS.map((ink, i) => [ink, `--dimension-p${i + 1}`]))("badge de dimensión %s", (ink, hue) => {
    // `dimension-tint` de tailwind.config.ts: 8 % del hue sobre --dim-tint-base.
    const bg = over(resolve(theme, hue), token("--dim-tint-base"), 0.08);
    expect(ratio(token(ink), bg)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it("botones, badge earned y chip seleccionado", () => {
    const white = token("--on-primary");
    expect(ratio(white, token("--color-primary")), "primario").toBeGreaterThanOrEqual(AA_TEXT);
    expect(ratio(white, token("--danger-fill")), "destructivo").toBeGreaterThanOrEqual(AA_TEXT);
    expect(ratio(white, token("--hg-orange-700")), "earned").toBeGreaterThanOrEqual(AA_TEXT);
    const [fg, bg] =
      theme === "light"
        ? [token("--hg-green-700"), token("--hg-green-100")]
        : [token("--text-link"), over(resolve(theme, "--tone-sel-bg"), page)];
    expect(ratio(fg, bg), "chip").toBeGreaterThanOrEqual(AA_TEXT);
  });

  it("anillo de foco y palabra de acento en titulares (≥ 3:1)", () => {
    expect(ratio(token("--focus-ring"), page)).toBeGreaterThanOrEqual(AA_LARGE);
    expect(ratio(token("--hg-orange"), page)).toBeGreaterThanOrEqual(AA_LARGE);
  });
});

// ─────────────────────────── 4. Tipografías retiradas ───────────────────────────

describe("tipografía", () => {
  it("no vuelven font-mono, font-data, Roboto ni JetBrains", () => {
    const hits = findAll(/\bfont-(?:mono|data)\b|Roboto|JetBrains/);
    expect(hits, `Cifras: "font-sans tabular-nums"; código: ".code-font".\n${hits.join("\n")}`).toEqual([]);
  });
});
