import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { Block, LearningUnitAttempt, LearningUnitDetail } from "@/lib/types";

import { SegmentedProgress } from "../SegmentedProgress";
import { UnitBackToBackPlayer } from "../UnitBackToBackPlayer";
import { UnitStoriesPlayer } from "../UnitStoriesPlayer";

vi.mock("@/lib/motion/useShouldAnimate", () => ({ useShouldAnimate: () => false }));
const { submitReflection } = vi.hoisted(() => ({ submitReflection: vi.fn(async () => ({})) }));
vi.mock("@/lib/api", () => ({
  apiCompleteBlock: vi.fn(),
  apiSubmitQuiz: vi.fn(),
  apiSubmitReflection: submitReflection,
  apiGetMyPath: vi.fn(async () => ({ next_step: null })),
}));

const textBlock = (id: string, tone?: "cream" | "charcoal"): Block => ({
  id, position: 1, required: false, block_type: "text_context", variant: "context", eyebrow: id.toUpperCase(), body: "Cuerpo.",
  citation: null, applies_to: null, requires_evidence_block_id: null, hero_stat: null, checklist_items: null,
  ...(tone ? { presentation: { tone } } : {}),
});
const reflection = (required: boolean): Block => ({
  id: "r", position: 2, required, block_type: "reflection_write", eyebrow: "REFLEXIÓN", prompt: "¿Qué vas a probar?",
  min_chars: 5, max_chars: 100, example: null,
}) as Block;
const unitOf = (blocks: Block[]): LearningUnitDetail => ({
  id: "u", slug: "u", title: "Unidad", dimension_code: "CP", pillar_code: null, unit_number: 1, competency_code: null,
  level_code: "L1", mentor_id: null, published_at: null, estimated_duration_seconds: 300, narrative_tone: null, keywords: null, blocks,
});
const done = (ids: string[]): LearningUnitAttempt => ({
  id: "a", unit_id: "u", started_at: null, completed_at: null,
  block_progress: ids.map((id) => ({ unit_block_id: id, status: "completed" as const, submitted_at: null })),
});

describe("SegmentedProgress", () => {
  it.each([3, 5, 9])("%i bloques: un segmento por bloque; solo se vuelve a completados anteriores", (n) => {
    const blocks = Array.from({ length: n }, (_, i) => textBlock(`b${i}`));
    const jump = vi.fn();
    const { container } = render(
      <SegmentedProgress blocks={blocks} blockProgress={done(blocks.map((b) => b.id)).block_progress} currentIndex={1} onJumpBack={jump} />,
    );
    expect(container.querySelectorAll(".glass-track")).toHaveLength(n);
    expect(screen.getByRole("progressbar").getAttribute("aria-label")).toBe(`Paso 2 de ${n}`);
    expect(screen.getAllByRole("button")).toHaveLength(1); // los de adelante no son botones
    fireEvent.click(screen.getByRole("button", { name: "Volver al paso 1" }));
    expect(jump).toHaveBeenCalledWith(0);
  });
});

describe.each([
  ["mobile", UnitStoriesPlayer],
  ["desktop", UnitBackToBackPlayer],
])("player %s", (_name, Player) => {
  it("el primario pasa de «Enviar» a «Continuar» y nunca avanza solo", async () => {
    render(<Player unit={unitOf([reflection(true), textBlock("t")])} attempt={done([])} onClose={() => {}} />);
    const send = await screen.findByRole("button", { name: "Enviar" });
    expect((send as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByRole("button", { name: "Saltar" })).toBeNull();
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "Algo distinto" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Continuar" })).toBeTruthy());
    expect(submitReflection).toHaveBeenCalled();
    expect(screen.getByText("Reflexión guardada")).toBeTruthy(); // sigue en el mismo bloque
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.getByText("T")).toBeTruthy();
  });

  it("un bloque opcional con acción pendiente se puede saltar", async () => {
    render(<Player unit={unitOf([reflection(false), textBlock("t")])} attempt={done([])} onClose={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Saltar" }));
    expect(screen.getByText("T")).toBeTruthy();
  });

  it("cada pantalla fija su tema; sin tags también va sobre el escenario", () => {
    const unit = unitOf([textBlock("uno", "cream"), textBlock("dos", "charcoal")]);
    const { container, unmount } = render(<Player unit={unit} attempt={done(["uno", "dos"])} onClose={() => {}} />);
    const stages = () => [...container.querySelectorAll<HTMLElement>("[data-stage]")].map((s) => s.dataset.theme);
    expect(stages()).toEqual(["light"]); // uno solo: el del bloque no se duplica
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(stages()).toEqual(["dark"]);
    fireEvent.click(screen.getByRole("button", { name: "Volver" }));
    expect(stages()).toEqual(["light"]);
    unmount();
    const untagged = render(<Player unit={unitOf([textBlock("uno")])} attempt={done(["uno"])} onClose={() => {}} />);
    expect(untagged.container.querySelectorAll("[data-stage]")).toHaveLength(1);
  });
});

describe("toque lateral en mobile", () => {
  it("navega en el 15 % lateral, pero no sobre algo interactivo", () => {
    const unit = unitOf([textBlock("uno", "cream"), textBlock("dos", "cream")]);
    const rect = vi
      .spyOn(HTMLElement.prototype, "getBoundingClientRect")
      .mockReturnValue({ left: 0, top: 0, width: 400, height: 700 } as DOMRect);
    render(<UnitStoriesPlayer unit={unit} attempt={done(["uno", "dos"])} onClose={() => {}} />);
    fireEvent.click(screen.getByText("UNO"), { clientX: 200 });
    expect(screen.getByText("UNO")).toBeTruthy();
    fireEvent.click(screen.getByText("UNO"), { clientX: 390 });
    expect(screen.getByText("DOS")).toBeTruthy();
    rect.mockRestore(); // restoreAllMocks borraría también el stub global de matchMedia
  });
});

describe("video en escritorio", () => {
  const video = {
    id: "v", position: 1, required: false, block_type: "video_intro", video_url: "https://x/v.mp4", poster_url: null,
    duration_seconds: 72, subtitle_url: null, transcript_text: "Hola equipo.", eyebrow_label: "VIDEO 1",
    chapters: [{ start_sec: 0, label: "Inicio" }, { start_sec: 30, label: "Cómo pedirlo" }],
  } as Block;

  it("columna de contexto con capítulos y transcripción; el video sigue la altura de la fila", () => {
    const { container } = render(
      <UnitBackToBackPlayer unit={unitOf([video, textBlock("t")])} attempt={done(["v"])} onClose={() => {}} />,
    );
    const panel = screen.getByRole("complementary", { name: "Sobre este video" });
    expect(panel.textContent).toContain("VIDEO 1 · Paso 1 de 2");
    expect(screen.getByRole("button", { name: /Cómo pedirlo/ })).toBeTruthy();
    expect(screen.getByText("Transcripción")).toBeTruthy();
    const frame = container.querySelector("video")!.closest(".aspect-\\[9\\/16\\]")!;
    expect(frame.className).toContain("h-full");
    expect(frame.className).not.toContain("85vh");
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(screen.queryByRole("complementary", { name: "Sobre este video" })).toBeNull();
  });
});
