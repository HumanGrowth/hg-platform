import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { Block, LearningUnitAttempt, LearningUnitDetail } from "@/lib/types";

import { UnitBackToBackPlayer } from "../UnitBackToBackPlayer";
import { UnitStoriesPlayer } from "../UnitStoriesPlayer";
import { blockLabel } from "../stage/block-labels";

const { submit } = vi.hoisted(() => ({ submit: vi.fn(async () => ({ payload: {}, block_completed: true })) }));
vi.mock("@/lib/api", () => ({
  apiCompleteBlock: vi.fn(async (_s: string, id: string) => ({ unit_block_id: id, status: "completed", submitted_at: null })),
  apiSubmitQuiz: vi.fn(),
  apiSubmitReflection: vi.fn(),
  apiSubmitInteractive: submit,
  apiGetLastInteractive: vi.fn(async () => null),
  apiGetMyPath: vi.fn(async () => ({ next_step: null })),
}));
vi.mock("@/lib/motion/useShouldAnimate", () => ({ useShouldAnimate: () => false }));

type Raw = Record<string, unknown> & { type: string; required?: boolean; questions?: Raw[] };
const FIXTURES = resolve(__dirname, "../../../../../backend/tests/fixtures/wave3");
const DYNAMICS = ["sort_cards", "spectrum", "commitment"];

/** La misma unit que sirve la API: la forma la fija `test_wave3_units_import.py`. */
function load(code: string): LearningUnitDetail {
  const raw = JSON.parse(readFileSync(resolve(FIXTURES, `${code}.json`), "utf8")) as LearningUnitDetail & { blocks: unknown };
  const withIds = (items: unknown, prefix: string) =>
    (items as object[] | undefined)?.map((o, i) => ({ id: `${prefix}${i}`, position: i + 1, ...o }));
  const blocks = (raw.blocks as unknown as Raw[]).map((b, i): Block => {
    const { type, required = true, ...rest } = b;
    const base = { id: `b${i}`, position: i + 1, required, block_type: type };
    if (DYNAMICS.includes(type)) return { ...base, config: rest } as Block;
    if (type.startsWith("video_")) return { ...base, ...rest, video_url: "https://cdn.test/v.mp4", poster_url: null, chapters: null } as unknown as Block;
    if (type.startsWith("text_")) {
      const { template, tone, ...text } = rest;
      return {
        citation: null, applies_to: null, requires_evidence_block_id: null, hero_stat: null, checklist_items: null,
        ...base, ...text, variant: type.slice(5), presentation: { template, tone },
      } as unknown as Block;
    }
    const questions = b.questions?.map((q, k) => ({
      ...q, id: `q${k}`, question_type: q.type, options: withIds(q.options, `o${k}`), items: withIds(q.items, `i${k}`),
    }));
    return { ...base, example: null, ...rest, ...(questions && { questions }) } as unknown as Block;
  });
  return { ...raw, id: "u", mentor_id: null, published_at: "2026-12-17", competency_code: null, blocks };
}

const attempt = (unit: LearningUnitDetail): LearningUnitAttempt => ({
  id: "a", unit_id: "u", started_at: null, completed_at: null,
  block_progress: unit.blocks.filter((b) => b.required).map((b) => ({ unit_block_id: b.id, status: "completed", submitted_at: null })),
});

describe.each([
  ["CP-L1-P1-002", /Faltan las fuentes en la tabla 2/],
  ["CP-L2-P5-009", /¿Cuándo termina hoy tu jornada de trabajo\?/],
])("%s", (code, dynamicText) => {
  it.each([
    ["móvil", UnitStoriesPlayer],
    ["escritorio", UnitBackToBackPlayer],
  ])("todos los bloques se dibujan en el player de %s", async (_n, Player) => {
    const unit = load(code);
    for (const block of unit.blocks) {
      const one = { ...unit, blocks: [block] };
      const { container, unmount } = render(<Player unit={one} attempt={attempt(one)} onClose={() => {}} />);
      await waitFor(() => expect(container.querySelector("[aria-busy=true]")).toBeNull());
      expect(screen.getAllByText(blockLabel(block)).length).toBeGreaterThan(0);
      expect(screen.queryByText(/no se puede mostrar/)).toBeNull();
      unmount();
    }
  });

  it("muestra la dinámica con su contenido", async () => {
    const unit = load(code);
    const one = { ...unit, blocks: unit.blocks.filter((b) => DYNAMICS.includes(b.block_type)).slice(0, 1) };
    render(<UnitStoriesPlayer unit={one} attempt={attempt(one)} onClose={() => {}} />);
    expect(await screen.findByText(dynamicText)).toBeTruthy();
  });
});

describe("dinámica dentro del player", () => {
  it("el primario guarda y pasa a «Continuar»; antes se puede saltar", async () => {
    const unit = load("CP-L2-P5-009");
    const one = { ...unit, blocks: unit.blocks.filter((b) => b.block_type === "spectrum") };
    render(<UnitStoriesPlayer unit={one} attempt={attempt(one)} onClose={() => {}} />);
    fireEvent.click(await screen.findByRole("button", { name: "Marcar" }));
    expect(await screen.findByRole("button", { name: "Continuar" })).toBeTruthy();
    expect(submit).toHaveBeenCalledWith(unit.slug, one.blocks[0].id, { value: 50 });
    expect(screen.queryByRole("button", { name: "Saltar" })).toBeNull();
  });
});
