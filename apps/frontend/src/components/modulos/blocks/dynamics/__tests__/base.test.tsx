import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BlockRenderer } from "@/components/modulos/BlockRenderer";
import type { Block } from "@/lib/types";

import { DynamicFrame, useSaver } from "../parts";
import { DYNAMIC_VIEWS, type DynamicViewProps } from "../registry";

const block = (o: object): Block =>
  ({ id: "d", position: 1, required: true, block_type: "scenario", config: { eyebrow: "Hoy" }, ...o }) as Block;

const handlers = (o: object = {}) => ({
  isCompleted: false,
  onCompleteBlock: vi.fn(async () => {}),
  onSubmitQuiz: vi.fn(),
  onSubmitReflection: vi.fn(),
  ...o,
});

/** Vista de prueba: un botón que guarda siempre la misma respuesta. */
function Probe({ config, last, save }: DynamicViewProps<{ eyebrow: string }>) {
  const saver = useSaver(save);
  return (
    <DynamicFrame
      eyebrow={config.eyebrow}
      saver={saver}
      action={saver.state === "saved" ? null : { label: "Enviar", disabled: false, run: () => void saver.run({ n: 1 }) }}
    >
      <p>anterior: {JSON.stringify(last?.payload ?? null)}</p>
    </DynamicFrame>
  );
}

const original = { ...DYNAMIC_VIEWS };
afterEach(() => {
  for (const k of Object.keys(DYNAMIC_VIEWS)) delete DYNAMIC_VIEWS[k as keyof typeof DYNAMIC_VIEWS];
  Object.assign(DYNAMIC_VIEWS, original);
});

describe("bloques interactivos: base", () => {
  it.each([
    ["config inválida", block({ config: null })],
    ["tipo que este build no conoce", block({ block_type: "holograma" })],
    ["tipo ajeno a las dinámicas", { id: "x", position: 1, required: true, block_type: "otro" } as unknown as Block],
  ])("%s: aviso discreto y la unit no se traba", async (_n, b) => {
    const h = handlers({ onCompleteBlock: vi.fn(async () => Promise.reject(new Error("sin red"))) });
    render(<BlockRenderer block={b} dimensionCode="CP" {...h} />);
    expect(screen.getByRole("status").textContent).toContain("no se puede mostrar");
    await waitFor(() => expect(h.onCompleteBlock).toHaveBeenCalledTimes(1));
  });

  it("si falla el guardado, avisa y permite reintentar la misma respuesta", async () => {
    DYNAMIC_VIEWS.scenario = Probe;
    const submit = vi.fn().mockRejectedValueOnce(new Error("500")).mockResolvedValue({});
    render(<BlockRenderer block={block({})} dimensionCode="CP" {...handlers()} onSubmitInteractive={submit} />);
    fireEvent.click(screen.getByRole("button", { name: "Enviar" }));
    fireEvent.click(await screen.findByRole("button", { name: "Reintentar" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(submit.mock.calls).toEqual([[{ n: 1 }], [{ n: 1 }]]);
  });

  it("al volver a un bloque completado carga la respuesta; si no se puede leer, sigue", async () => {
    DYNAMIC_VIEWS.scenario = Probe;
    const load = vi.fn(async () => ({ payload: { n: 7 }, answered_at: "2026-12-01T00:00:00Z" }));
    const { unmount } = render(
      <BlockRenderer block={block({})} {...handlers({ isCompleted: true })} onLoadInteractive={load} />,
    );
    expect(await screen.findByText('anterior: {"n":7}')).toBeTruthy();
    unmount();
    const fails = vi.fn(async () => Promise.reject(new Error("500")));
    render(<BlockRenderer block={block({})} {...handlers({ isCompleted: true })} onLoadInteractive={fails} />);
    expect(await screen.findByText("anterior: null")).toBeTruthy();
  });
});
