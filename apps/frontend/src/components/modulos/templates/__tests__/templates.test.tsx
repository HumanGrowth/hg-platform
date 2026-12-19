import { act, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BlockRenderer } from "../../BlockRenderer";
import type { BlockPresentation, TextBlock } from "@/lib/types";

import { resolvePresentation, statSizeClass } from "../style";

vi.mock("@/lib/motion/useShouldAnimate", () => ({ useShouldAnimate: () => false }));

const noop = vi.fn(async () => {});
const handlers = {
  isCompleted: false,
  onCompleteBlock: noop,
  onSubmitQuiz: vi.fn(async () => ({ results: [], block_completed: true })),
  onSubmitReflection: noop,
};

function text(overrides: Partial<TextBlock>, presentation?: BlockPresentation | null): TextBlock {
  return {
    id: "t-1",
    position: 2,
    required: false,
    block_type: "text_context",
    variant: "context",
    eyebrow: "EL DATO",
    body: "Cuerpo del bloque.",
    citation: null,
    applies_to: null,
    requires_evidence_block_id: null,
    hero_stat: null,
    checklist_items: null,
    ...(presentation !== undefined ? { presentation } : {}),
    ...overrides,
  };
}

const CITATION = { text: "t", source: "WEF 2025", year: 2025, doi_or_url: "https://wef.org/x", tier: "rct" as const };

function frame(container: HTMLElement) {
  return container.querySelector("[data-template]") as HTMLElement;
}

function stage(container: HTMLElement) {
  return container.querySelector("[data-stage]") as HTMLElement;
}

afterEach(() => vi.clearAllMocks());

describe("BlockRenderer · bloques CON presentation → plantilla social", () => {
  it("stat verde: escenario oscuro (sin fondo plano), marco fluido, número gigante, eyebrow y fuente", () => {
    const block = text(
      {
        block_type: "text_evidence",
        variant: "evidence",
        body: ">> No se van por el sueldo. ==Era evitable==.",
        hero_stat: { value: "79%", label: "de las renuncias evitables", source: "WEF, 2025" },
      },
      { template: "stat", tone: "green" },
    );
    const { container } = render(<BlockRenderer block={block} dimensionCode="CP" {...handlers} />);
    const f = frame(container);
    expect(f.dataset.template).toBe("stat");
    expect(f.dataset.tone).toBe("green");
    expect(f.dataset.register).toBe("dato");
    expect(f.className).not.toMatch(/\bbg-/);
    expect(stage(container).dataset.theme).toBe("dark");
    // el display decide: el marco NO fija aspect-ratio, es un contenedor de tamaño
    expect(f.className).toContain("[container-type:size]");
    expect(f.className).not.toMatch(/aspect-/);
    expect(f.dataset.format).toBe("story"); // el tag del autor se conserva (exportación)
    expect(screen.getByLabelText("79% — de las renuncias evitables").className).toContain("font-display");
    expect(screen.getByText("EL DATO")).toBeTruthy();
    const headline = container.querySelector("p.font-display.uppercase"); // >> headline
    expect(headline?.textContent).toBe("No se van por el sueldo. Era evitable.");
    expect(screen.getByText("Era evitable").tagName).toBe("MARK");
    expect(screen.getByText(/Fuente: WEF, 2025/)).toBeTruthy();
    // la cifra va en el ink de la dimensión (el tema del escenario elige el valor)
    expect(screen.getByLabelText("79% — de las renuncias evitables").className).toContain("text-dimension-ink-p1");
  });

  it("quote: pausa oscura, QuoteMark, una palabra en ámbar y atribución con filete", () => {
    const block = text(
      { block_type: "text_evidence", variant: "evidence", body: "Contexto de la cita." },
      { template: "quote", pull_quote: { text: "Lo que se mide, ==se mejora==.", attribution: "Peter Drucker" } },
    );
    const { container } = render(<BlockRenderer block={block} dimensionCode="PR" {...handlers} />);
    expect(frame(container).dataset.template).toBe("quote");
    expect(container.querySelector("svg[viewBox='0 0 100 64']")).not.toBeNull(); // QuoteMark
    expect(frame(container).dataset.register).toBe("pausa");
    expect(stage(container).dataset.theme).toBe("dark"); // aunque el tone sea cream
    expect(screen.getByText("se mejora").className).toContain("text-hg-amber");
    expect(screen.getByText("se mejora").closest("p")?.className).toContain("font-heading");
    expect(screen.getByText("Peter Drucker").previousElementSibling?.className).toContain("bg-hg-gold");
    expect(screen.getByText("Contexto de la cita.")).toBeTruthy();
  });

  it("quote auto-detectado desde `>` del cuerpo (sin pull_quote)", () => {
    const block = text(
      { block_type: "text_evidence", variant: "evidence", body: "> Frase textual del usuario.\n\nAtribución al pie." },
      { tone: "charcoal" },
    );
    const { container } = render(<BlockRenderer block={block} dimensionCode="CP" {...handlers} />);
    expect(frame(container).dataset.template).toBe("quote");
    expect(stage(container).dataset.theme).toBe("dark");
    expect(screen.getByText("Frase textual del usuario.").className).toContain("font-heading");
    expect(container.querySelector("[data-accent]")).toBeNull(); // sin `==` no hay acento
  });

  it("steps: numera checklist_items y auto-detecta la lista del cuerpo", () => {
    const explicit = text(
      { block_type: "text_solution", variant: "solution", checklist_items: [{ title: "Frená", detail: "Un minuto." }, { title: "Respirá", detail: null }] },
      { template: "steps" },
    );
    const { container, unmount } = render(<BlockRenderer block={explicit} dimensionCode="SA" {...handlers} />);
    expect(container.querySelectorAll("ol > li")).toHaveLength(2);
    expect(screen.getByText("Un minuto.")).toBeTruthy();
    unmount();

    const detected = text(
      { block_type: "text_solution", variant: "solution", body: "Antes de reaccionar:\n\n1. Frená\n2. Respirá\n3. Elegí" },
      { tone: "cream" },
    );
    const r2 = render(<BlockRenderer block={detected} dimensionCode="SA" {...handlers} />);
    expect(frame(r2.container).dataset.template).toBe("steps");
    expect(r2.container.querySelectorAll("ol > li")).toHaveLength(3);
    // la lista no se duplica en el cuerpo: sólo queda la intro
    expect(screen.getByText("Antes de reaccionar:")).toBeTruthy();
    expect(screen.getAllByText("Frená")).toHaveLength(1);
  });

  it("tip: HexIcon del pilar de la unit", () => {
    const block = text(
      { block_type: "text_solution", variant: "solution", body: "Escribí la única decisión que debe salir de la reunión." },
      { template: "tip" },
    );
    const { container } = render(<BlockRenderer block={block} dimensionCode="PI" {...handlers} />);
    expect(frame(container).dataset.template).toBe("tip");
    const img = container.querySelector("img") as HTMLImageElement;
    expect(img.getAttribute("src")).toContain("hex-bulb-128");
  });

  it("editorial: al aire, en claro y sin MosaicBand; `format` no fija el marco en la app", () => {
    const block = text({}, { format: "feed" });
    const { container } = render(<BlockRenderer block={block} dimensionCode="CP" {...handlers} />);
    const f = frame(container);
    expect(f.dataset.template).toBe("editorial");
    expect(f.dataset.format).toBe("feed");
    expect(f.className).not.toMatch(/aspect-/);
    expect(f.dataset.register).toBe("aire");
    expect(stage(container).dataset.theme).toBe("light"); // tone default
    expect(container.querySelector("[class*=glass-fill]")).toBeNull();
    expect(container.querySelector("[aria-hidden].flex.w-full.overflow-hidden")).toBeNull(); // MosaicBand
  });

  it("motif mosaic ya no dibuja banda; tone dimension refuerza el blob del pilar", () => {
    const block = text({}, { motif: "mosaic", tone: "dimension" });
    const { container } = render(<BlockRenderer block={block} dimensionCode="CP" {...handlers} />);
    const ambient = container.querySelector(".fx-stage") as HTMLElement;
    expect(ambient.style.getPropertyValue("--fx-hue")).toBe("var(--dimension-p1)");
    expect(ambient.dataset.strong).toBe("true");
    expect(stage(container).dataset.theme).toBe("light");
    expect(container.querySelector("[aria-hidden].flex.w-full.overflow-hidden")).toBeNull();
  });

  it("format wide/story no cambia el marco: lo dicta el display", () => {
    for (const format of ["wide", "story", "portrait", "li-infographic"] as const) {
      const { container, unmount } = render(
        <BlockRenderer block={text({}, { format })} dimensionCode="CP" {...handlers} />,
      );
      expect(frame(container).className).not.toMatch(/aspect-/);
      unmount();
    }
  });

  it("template explícito que no aplica degrada sin romper (stat sin dato)", () => {
    const block = text({ body: "Sin ningún número." }, { template: "stat" });
    const { container } = render(<BlockRenderer block={block} dimensionCode="CP" {...handlers} />);
    expect(frame(container).dataset.template).toBe("stat");
    expect(screen.getByText("Sin ningún número.")).toBeTruthy();
  });

  it("conserva el auto-complete a los 3s del look clásico", () => {
    vi.useFakeTimers();
    try {
      render(<BlockRenderer block={text({}, { tone: "green" })} dimensionCode="CP" {...handlers} />);
      expect(noop).not.toHaveBeenCalled();
      act(() => {
        vi.advanceTimersByTime(3100);
      });
      expect(noop).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("resolvePresentation · énfasis y accent", () => {
  const b = text({});
  it("emphasis_level explícito gana sobre narrative_tone", () => {
    expect(resolvePresentation({ ...b, presentation: { emphasis_level: "calm" } }, { narrativeTone: "active" }).emphasis).toBe("calm");
  });
  it("narrative_tone active sube a bold; el resto queda calm", () => {
    const withTag = { ...b, presentation: { tone: "green" as const } };
    expect(resolvePresentation(withTag, { narrativeTone: "active" }).emphasis).toBe("bold");
    expect(resolvePresentation(withTag, { narrativeTone: "contemplative" }).emphasis).toBe("calm");
    expect(resolvePresentation(withTag, {}).emphasis).toBe("calm");
  });
  it("accent auto sobre cream = hue del pilar; explícito gana", () => {
    const cream = { ...b, presentation: { tone: "cream" as const } };
    expect(resolvePresentation(cream, { dimensionCode: "CP" }).accent.text).toBe("text-dimension-ink-p1");
    expect(resolvePresentation(cream, { dimensionCode: "RE" }).accent.text).toBe("text-dimension-ink-p3");
    const orange = { ...b, presentation: { accent: "orange" as const } };
    expect(resolvePresentation(orange, { dimensionCode: "RE" }).accent.text).toContain("orange");
  });
  it("defaults: format story, tone cream", () => {
    const r = resolvePresentation({ ...b, presentation: { motif: "none" } }, { dimensionCode: "CP" });
    expect(r.format).toBe("story");
    expect(r.tone).toBe("cream");
  });
});

describe("BlockRenderer · bloques SIN tags van por las plantillas (auto-detect)", () => {
  it("presentation ausente / null / {} → misma plantilla auto-detectada", () => {
    for (const presentation of [undefined, null, {}] as const) {
      const { container, unmount } = render(
        <BlockRenderer block={text({}, presentation)} dimensionCode="CP" {...handlers} />,
      );
      expect(container.querySelector("[data-template]")?.getAttribute("data-template")).toBe("editorial");
      unmount();
    }
  });

  it("narrative_tone bold: el emphasis llega a la plantilla", () => {
    const block = text({ block_type: "text_evidence", variant: "evidence", body: ">> Titular", hero_stat: { value: "9%", label: "x", source: null } }, { template: "stat" });
    render(<BlockRenderer block={block} dimensionCode="CP" narrativeTone="active" {...handlers} />);
    expect(screen.getByText("Titular").className).toContain("11.5cqmin");
    expect(screen.getByLabelText("9% — x").className).toContain("37cqmin");
  });
});

describe("tipografía fluida: escala con el marco (cqmin), no con el viewport", () => {
  it("el tamaño no depende de breakpoints y no pisa al color (tailwind-merge)", () => {
    const block = text(
      { block_type: "text_evidence", variant: "evidence", body: ">> Titular", hero_stat: { value: "9%", label: "x", source: null } },
      { template: "stat", tone: "green" },
    );
    render(<BlockRenderer block={block} dimensionCode="CP" {...handlers} />);
    const headline = screen.getByText("Titular");
    expect(headline.className).toMatch(/text-\[length:clamp\(.*cqmin.*\)\]/);
    expect(headline.className).toContain("text-fg"); // el color sobrevive junto al tamaño
    expect(headline.className).toContain("leading-[1.02]"); // y el interlineado también
    expect(headline.className).not.toMatch(/\bsm:text-/);
    const stat = screen.getByLabelText("9% — x");
    expect(stat.className).toMatch(/cqmin/);
    expect(stat.className).toContain("text-dimension-ink-p1");
    expect(stat.className).toContain("leading-none");
    expect(stat.className).not.toMatch(/\bsm:text-/);
  });
});

describe("orientación del marco (el display decide el layout)", () => {
  const RealRO = globalThis.ResizeObserver;
  afterEach(() => {
    globalThis.ResizeObserver = RealRO;
  });

  /** ResizeObserver que reporta un tamaño fijo apenas se observa. */
  function fakeBox(width: number, height: number) {
    globalThis.ResizeObserver = class {
      cb: ResizeObserverCallback;
      constructor(cb: ResizeObserverCallback) {
        this.cb = cb;
      }
      observe() {
        this.cb([{ contentRect: { width, height } } as ResizeObserverEntry], this as unknown as ResizeObserver);
      }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  }

  const statBlock = () =>
    text(
      { block_type: "text_evidence", variant: "evidence", body: "Texto del dato.", hero_stat: { value: "79%", label: "x", source: null } },
      { template: "stat" },
    );

  it("sin medida (SSR / jsdom) → retrato, apilado", () => {
    const { container } = render(<BlockRenderer block={statBlock()} dimensionCode="CP" {...handlers} />);
    expect(frame(container).dataset.orientation).toBe("portrait");
    expect(container.querySelector(".grid-cols-\\[minmax\\(0\\,5fr\\)_minmax\\(0\\,7fr\\)\\]")).toBeNull();
  });

  it("marco apaisado (columna de desktop) → stat en dos columnas", () => {
    fakeBox(1000, 600);
    const { container } = render(<BlockRenderer block={statBlock()} dimensionCode="CP" {...handlers} />);
    expect(frame(container).dataset.orientation).toBe("landscape");
    expect(container.querySelector("[class*='grid-cols-[minmax(0,5fr)_minmax(0,7fr)]']")).not.toBeNull();
  });

  it("marco retrato (teléfono / tablet vertical) → apilado", () => {
    fakeBox(390, 760);
    const { container } = render(<BlockRenderer block={statBlock()} dimensionCode="CP" {...handlers} />);
    expect(frame(container).dataset.orientation).toBe("portrait");
    expect(container.querySelector("[class*='grid-cols-[minmax(0,5fr)']")).toBeNull();
  });

  it("steps apaisado → grilla de 2 columnas; tip apaisado → ícono al costado", () => {
    fakeBox(1000, 600);
    const steps = text(
      { block_type: "text_solution", variant: "solution", checklist_items: [{ title: "a", detail: null }, { title: "b", detail: null }] },
      { template: "steps" },
    );
    const r1 = render(<BlockRenderer block={steps} dimensionCode="CP" {...handlers} />);
    expect(r1.container.querySelector("ol")?.className).toContain("grid-cols-2");
    r1.unmount();
    const tip = text({ block_type: "text_solution", variant: "solution", body: "Una acción corta." }, { template: "tip" });
    const r2 = render(<BlockRenderer block={tip} dimensionCode="CP" {...handlers} />);
    expect(r2.container.querySelector("img")?.closest("div.flex.items-center")).not.toBeNull();
  });

  it("steps y tip ofrecen 'Guardar en mi cuaderno' (se había perdido con las plantillas)", () => {
    const steps = text(
      { block_type: "text_solution", variant: "solution", checklist_items: [{ title: "a", detail: null }] },
      { template: "steps" },
    );
    const r1 = render(<BlockRenderer block={steps} dimensionCode="CP" {...handlers} />);
    expect(screen.getByText("Guardar en mi cuaderno")).toBeTruthy();
    r1.unmount();
    const tip = text({ block_type: "text_solution", variant: "solution", body: "Una acción corta." }, { template: "tip" });
    render(<BlockRenderer block={tip} dimensionCode="CP" {...handlers} />);
    expect(screen.getByText("Guardar en mi cuaderno")).toBeTruthy();
  });
});

describe("cifra y vidrio", () => {
  it("un valor largo baja de escala para entrar en una línea", () => {
    expect(statSizeClass("79%")).toContain("37cqmin");
    expect(statSizeClass("3 de cada 4")).toContain("14cqmin");
    expect(statSizeClass("58%", true)).toContain("22cqw"); // apaisado: limitado por el ancho
  });
  it("text_reflection: el checklist de práctica va sobre vidrio", () => {
    const b = text({ block_type: "text_reflection", variant: "reflection", body: "1. Una\n2. Dos" }, { tone: "cream" });
    const { container } = render(<BlockRenderer block={b} dimensionCode="CP" {...handlers} />);
    expect(frame(container).dataset.register).toBe("vidrio");
    expect(container.querySelector(".glass-fill-strong.shadow-glass")).not.toBeNull();
  });
});

describe("W3-06 · plantillas contrast, recap y model", () => {
  const render0 = (block: TextBlock) => render(<BlockRenderer block={block} {...handlers} dimensionCode="CP" />);

  it("contrast: titular, los dos lados con sus etiquetas, «≠» decorativo y la conclusión", () => {
    const { container } = render0(
      text(
        { body: ">> Dijo una cosa. Escuchó ==otra==.\n\nLa primera frase ayuda a mejorar." },
        { template: "contrast", left_label: "Lo que dijo", left: "No está soportado.", right_label: "Lo que escuchó", right: "No sirvo." },
      ),
    );
    expect(frame(container).dataset.template).toBe("contrast");
    expect(screen.getByText("Lo que dijo")).toBeTruthy();
    expect(screen.getByText("No sirvo.")).toBeTruthy();
    expect(screen.getByText("≠").getAttribute("aria-hidden")).toBe("true");
    expect(screen.getByText("La primera frase ayuda a mejorar.")).toBeTruthy();
    expect(container.querySelector("mark, [data-accent]")?.textContent).toBe("otra");
  });

  it("recap: ítems numerados, el de emphasis en acento; charcoal pasa al registro pausa y usa ámbar", () => {
    const light = render0(text({ body: "Cierre." }, { template: "recap", items: ["Hora", "Línea", "Silencio"], emphasis: 1 }));
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    expect(screen.getByText("Línea").classList.contains("text-hg-orange-700")).toBe(true);
    expect(screen.getByText("Hora").classList.contains("text-fg")).toBe(true);
    expect(stage(light.container).dataset.theme).toBe("light");
    light.unmount();

    const dark = render0(text({ body: "Cierre." }, { template: "recap", tone: "charcoal", items: ["Leer", "Anclar"], emphasis: 0 }));
    expect(screen.getByText("Leer").classList.contains("text-hg-amber")).toBe(true);
    expect(stage(dark.container).dataset.theme).toBe("dark");
  });

  it("model: quién habla, una oración por ítem con su marca y el resto del cuerpo", () => {
    const { container } = render0(
      text(
        { body: ">> Tres oraciones\n\nAndrés: «Bien.»" },
        {
          template: "model",
          speaker: "Seba, a Andrés",
          text: "«Es del mes pasado.» «Era mi responsabilidad.» «Te lo paso en veinte minutos.»",
          marks: ["Nombrar", "Hacerse cargo"],
        },
      ),
    );
    expect(frame(container).dataset.template).toBe("model");
    expect(screen.getByText("Seba, a Andrés")).toBeTruthy();
    const items = screen.getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items[1].textContent).toContain("«Era mi responsabilidad.»Hacerse cargo");
    expect(items[2].textContent).toContain("«Te lo paso en veinte minutos.»");
    expect(screen.getByText("Andrés: «Bien.»")).toBeTruthy();
  });

  it("sin los campos, el cuerpo se ve como editorial", () => {
    const { container } = render0(text({ body: "Solo cuerpo." }, { template: "recap", items: ["Uno"] }));
    expect(frame(container).dataset.template).toBe("editorial");
    expect(screen.getByText("Solo cuerpo.")).toBeTruthy();
  });
});
