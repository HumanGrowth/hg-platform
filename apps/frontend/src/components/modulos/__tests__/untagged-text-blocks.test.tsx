/**
 * Bloques de texto SIN tags (W3-09): van por las plantillas y conservan lo que hacía
 * el look clásico: citas sin marcadores [n] y con nivel de evidencia y link,
 * checklist persistente, el dato con `HeroDataPoint` y «Guardar en mi cuaderno».
 */
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { TextBlock } from "@/lib/types";

import { BlockRenderer } from "../BlockRenderer";

vi.mock("@/lib/motion/useShouldAnimate", () => ({ useShouldAnimate: () => false }));

const handlers = {
  isCompleted: true,
  onCompleteBlock: vi.fn(async () => {}),
  onSubmitQuiz: vi.fn(async () => ({ results: [], block_completed: true })),
  onSubmitReflection: vi.fn(async () => {}),
};
const CITATION = { text: "Estudio de 500 equipos", source: "Journal X", year: 2020, doi_or_url: "https://doi.org/10.1/x", tier: "rct" as const };

function text(o: Partial<TextBlock>): TextBlock {
  return {
    id: "v3-1", position: 1, required: false, block_type: "text_context", variant: "context", eyebrow: "LA SITUACIÓN",
    body: "Un texto de contexto.", citation: null, applies_to: null, requires_evidence_block_id: null, hero_stat: null,
    checklist_items: null, ...o,
  };
}
const show = (b: TextBlock) => render(<BlockRenderer block={b} dimensionCode="CP" {...handlers} />);
const template = (c: HTMLElement) => c.querySelector<HTMLElement>("[data-template]")?.dataset.template;

beforeEach(() => {
  // El localStorage de jsdom no está disponible en todas las versiones de Node.
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("look v3 para bloques sin tags", () => {
  it("auto-detecta la plantilla, con presentation ausente o null", () => {
    expect(template(show(text({})).container)).toBe("editorial");
    expect(template(show(text({ presentation: null })).container)).toBe("editorial");
    expect(
      template(show(text({ block_type: "text_evidence", variant: "evidence", hero_stat: { value: "79%", label: "x", source: null } })).container),
    ).toBe("stat");
  });

  it("evidencia sin dato: no inventa una cifra y quita los marcadores [n]", () => {
    const { container } = show(text({ block_type: "text_evidence", variant: "evidence", body: "Lo dice un estudio [1]." }));
    expect(template(container)).toBe("editorial");
    expect(screen.getByText("Lo dice un estudio.")).toBeTruthy();
  });

  it("solución: checks persistentes sobre vidrio y un solo «Guardar»", () => {
    const b = text({ block_type: "text_solution", variant: "solution", checklist_items: [{ title: "Frená", detail: null }] });
    const first = show(b);
    fireEvent.click(screen.getByRole("checkbox", { name: "Frená" }));
    expect(screen.getAllByText("Guardar en mi cuaderno")).toHaveLength(1);
    first.unmount();
    show(b);
    expect(screen.getByRole("checkbox", { name: "Frená" }).getAttribute("aria-checked")).toBe("true");
  });

  it("la cita conserva nivel de evidencia, texto y link", () => {
    show(text({ block_type: "text_evidence", variant: "evidence", citation: CITATION }));
    expect(screen.getByText(/Estudio controlado: Estudio de 500 equipos/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver fuente" }).getAttribute("href")).toBe(CITATION.doi_or_url);
  });

  it("el dato con fuente propia conserva el link de la cita", () => {
    const { container } = show(
      text({
        block_type: "text_evidence",
        variant: "evidence",
        hero_stat: { value: "79%", label: "de las renuncias", source: "WEF 2025" },
        citation: CITATION,
      }),
    );
    expect(template(container)).toBe("stat");
    expect(container.querySelector("[data-hero-value], .font-display")?.textContent).toContain("79");
    expect(screen.getByRole("link", { name: "Ver fuente" }).getAttribute("href")).toBe(CITATION.doi_or_url);
  });

  it("práctica: checklist del cuerpo con su «Guardar»", () => {
    show(text({ block_type: "text_reflection", variant: "reflection", body: "Elegí una:\n\n- [ ] Notar cuándo aparece.\n- [ ] Anotarlo." }));
    expect(screen.getByText("Notar cuándo aparece.")).toBeTruthy();
    expect(screen.getAllByText("Guardar en mi cuaderno").length).toBeGreaterThan(0);
  });
});
