import { render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AmbientBackdrop } from "@/components/marketing/fx/AmbientBackdrop";
import type { Block, PresentationTone } from "@/lib/types";

import { registerFor, stageFor } from "../registers";
import { UnitStage } from "../UnitStage";

const block = (block_type: string) => ({ block_type }) as Block;

/** matchMedia que responde `true` solo a las queries que contienen alguna de `on`. */
function media(...on: string[]) {
  vi.spyOn(window, "matchMedia").mockImplementation(
    (q) => ({ matches: on.some((m) => q.includes(m)), media: q }) as MediaQueryList,
  );
}

beforeEach(() => media());
afterEach(() => vi.restoreAllMocks());

describe("registerFor", () => {
  it("lo interactivo es vidrio", () => {
    for (const t of ["quiz_recall", "reflection_write", "text_reflection"]) expect(registerFor(block(t))).toBe("vidrio");
  });
  it("texto según plantilla", () => {
    const b = block("text_evidence");
    expect(registerFor(b, { template: "stat", tone: "cream" })).toBe("dato");
    expect(registerFor(b, { template: "quote", tone: "cream" })).toBe("pausa");
    expect(registerFor(b, { template: "editorial", tone: "cream" })).toBe("aire");
    expect(registerFor(b, { template: "steps", tone: "charcoal" })).toBe("pausa");
    expect(registerFor(b)).toBe("aire");
  });
});

describe("stageFor · compatibilidad de tone", () => {
  it.each<[PresentationTone, string, string]>([
    ["cream", "light", "none"],
    ["charcoal", "dark", "none"],
    ["green", "dark", "green"],
    ["dimension", "light", "dimension"],
  ])("%s → %s / %s", (tone, theme, boost) => {
    expect(stageFor("aire", tone)).toEqual({ theme, boost });
  });
  it("pausa siempre es oscuro", () => {
    expect(stageFor("pausa", "cream").theme).toBe("dark");
  });
});

describe("UnitStage", () => {
  const ambient = (c: HTMLElement) => c.querySelectorAll<HTMLElement>(".fx-stage");

  it("fija el tema y el blob A toma la dimensión de la unit", () => {
    const { container } = render(<UnitStage theme="dark" dimensionCode="SA">x</UnitStage>);
    expect((container.firstChild as HTMLElement).dataset.theme).toBe("dark");
    expect(ambient(container)[0].style.getPropertyValue("--fx-hue")).toBe("var(--dimension-p4)");
    expect(container.querySelector("canvas, img")).toBeNull();
  });

  it("boost green usa el verde de marca reforzado", () => {
    const { container } = render(<UnitStage theme="dark" dimensionCode="CP" boost="green">x</UnitStage>);
    expect(ambient(container)[0].style.getPropertyValue("--fx-hue")).toBe("var(--hg-green)");
    expect(ambient(container)[0].dataset.strong).toBe("true");
  });

  it("anidado no dibuja un segundo fondo", () => {
    const { container } = render(
      <UnitStage theme="light">
        <UnitStage theme="light">x</UnitStage>
      </UnitStage>,
    );
    expect(ambient(container)).toHaveLength(1);
  });

  it("reduced motion: sin pointermove, sin requestAnimationFrame y sin halo", () => {
    media("reduced-motion", "hover: hover");
    const add = vi.spyOn(window, "addEventListener");
    const raf = vi.spyOn(window, "requestAnimationFrame");
    const { container } = render(<UnitStage theme="light">x</UnitStage>);
    expect(add.mock.calls.some(([type]) => type === "pointermove")).toBe(false);
    expect(raf).not.toHaveBeenCalled();
    expect(container.querySelector(".fx-cursor-glow")).toBeNull();
  });

  it("puntero táctil: el halo no se monta ni corre el loop", () => {
    media();
    const raf = vi.spyOn(window, "requestAnimationFrame");
    const { container } = render(<UnitStage theme="light">x</UnitStage>);
    expect(container.querySelector(".fx-cursor-glow")).toBeNull();
    expect(raf).not.toHaveBeenCalled();
  });

  it("con mouse el halo aparece; pestaña oculta → animación pausada", () => {
    media("hover: hover");
    const cancel = vi.spyOn(window, "cancelAnimationFrame");
    const { container } = render(<UnitStage theme="light">x</UnitStage>);
    expect(container.querySelector(".fx-cursor-glow")).not.toBeNull();
    expect(ambient(container)[0].dataset.paused).toBe("false");
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    expect(ambient(container)[0].dataset.paused).toBe("true");
    expect(cancel).toHaveBeenCalled();
  });
});

describe("AmbientBackdrop en marketing no cambia", () => {
  it("mismo DOM de siempre", () => {
    media("reduced-motion");
    const { container } = render(<AmbientBackdrop />);
    expect(container.innerHTML).toBe(
      '<div aria-hidden="true" class="fx-ambient pointer-events-none fixed inset-0 -z-[1] overflow-hidden">' +
        '<div class="fx-blob fx-blob-a"></div><div class="fx-blob fx-blob-b"></div>' +
        '<div class="fx-blob fx-blob-c"></div><div class="fx-cursor-glow"></div></div>',
    );
  });
});
