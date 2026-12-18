import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { BRAND, DIMENSION_HEX, THEME_TOKENS } from "@/lib/brand-colors";

/**
 * Texto «al aire» sobre los blobs de `UnitStage`: se mide contra el pico de cada
 * blob (opacidad del blob × alpha de su color), con el blob A reforzado en las 6
 * dimensiones. Es el peor caso: en pantalla el blur lo suaviza.
 */
type Rgb = number[];
const rgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (f: string, b: string, a: number): Rgb => rgb(f).map((c, i) => c * a + rgb(b)[i] * (1 - a));
const lum = (c: Rgb) => {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

const glass = readFileSync(path.resolve(__dirname, "../../../../app/glass.css"), "utf8");
const scoped = (name: string) => {
  const body = /\.unit-stage\[data-theme="light"\] \{([^}]+)\}/.exec(glass)?.[1] ?? "";
  return new RegExp(`${name}: (#[0-9a-f]{6})`).exec(body)?.[1] ?? "";
};

const OPACITY = { light: 0.35, dark: 0.24 };
const CODES = ["P1", "P2", "P3", "P4", "P5", "P6"] as const;
const INK = {
  P1: "--dim-carrera-ink",
  P2: "--dim-proposito-ink",
  P3: "--dim-relaciones-ink",
  P4: "--dim-salud-ink",
  P5: "--dim-paz-ink",
  P6: "--dim-estabilidad-ink",
} as const;

describe.each(["light", "dark"] as const)("contraste sobre el escenario · %s", (theme) => {
  const t = THEME_TOKENS[theme];
  const page = t["--surface-page"];
  const small: Record<string, string> =
    theme === "light"
      ? {
          fg: t["--text-strong"],
          body: scoped("--text-body"),
          link: scoped("--text-link"),
          accent: scoped("--text-accent"),
        }
      : { fg: t["--text-strong"], body: t["--text-body"], link: t["--text-link"], accent: BRAND.amber };

  it.each(CODES)("%s", (code) => {
    const hue = theme === "dark" && code === "P5" ? BRAND.slate300 : DIMENSION_HEX[code];
    const o = OPACITY[theme];
    const worst = (c: string) =>
      Math.min(
        ...[mix(hue, page, o * 0.55), mix(BRAND.green, page, o * 0.55), mix(BRAND.amber, page, o * 0.5), mix(BRAND.orange, page, o * 0.32)].map(
          (bg) => ratio(rgb(c), bg),
        ),
      );
    for (const [name, color] of Object.entries(small)) expect(worst(color), name).toBeGreaterThanOrEqual(4.5);
    // El ink de dimensión sobre el escenario es solo para la cifra (texto grande).
    expect(worst(t[INK[code]]), "cifra").toBeGreaterThanOrEqual(3);
  });
});

/**
 * W3-06 · palabras de acento de recap (display, ≥ 40 px) y el «≠» de contrast: texto grande,
 * AA pide 3:1 contra el peor punto del escenario. Naranja 700 en claro, ámbar en oscuro (pausa).
 */
describe("contraste de los acentos grandes de Wave 3", () => {
  const worstOn = (theme: "light" | "dark", c: string) => {
    const page = THEME_TOKENS[theme]["--surface-page"];
    const o = OPACITY[theme];
    const backgrounds = [
      ...CODES.map((code) => mix(DIMENSION_HEX[code], page, o * 0.55)),
      mix(BRAND.green, page, o * 0.55),
      mix(BRAND.amber, page, o * 0.5),
      mix(BRAND.orange, page, o * 0.32),
    ];
    return Math.min(...backgrounds.map((bg) => ratio(rgb(c), bg)));
  };

  // El naranja de marca no llega a 3:1 sobre el escenario claro: el acento grande usa su 700.
  it("recap claro: naranja 700", () => expect(worstOn("light", BRAND.orange700)).toBeGreaterThanOrEqual(3));
  it("recap oscuro: ámbar", () => expect(worstOn("dark", BRAND.amber)).toBeGreaterThanOrEqual(3));
  it("contrast «≠» claro: ink de ámbar", () =>
    expect(worstOn("light", THEME_TOKENS.light["--dim-estabilidad-ink"])).toBeGreaterThanOrEqual(3));
});
