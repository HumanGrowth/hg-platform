import { fireEvent, render, screen } from "@testing-library/react";
import { vi } from "vitest";

import { BlockRenderer } from "@/components/modulos/BlockRenderer";
import type { Block, DynamicBlockType, InteractiveLast, InteractivePayload } from "@/lib/types";

export const last = (payload: InteractivePayload, answered_at = "2026-12-01T15:00:00Z"): InteractiveLast => ({
  payload,
  answered_at,
});

/** Monta una dinámica sin player: el botón primario lo dibuja el propio bloque. */
export function showDynamic(
  type: DynamicBlockType,
  config: object,
  o: { last?: InteractiveLast | null; saved?: InteractivePayload; dimensionCode?: string; isCompleted?: boolean } = {},
) {
  const submit = vi.fn(async (_answer: object): Promise<InteractivePayload> => o.saved ?? {});
  const block = { id: "d", position: 1, required: false, block_type: type, config } as Block;
  const view = render(
    <BlockRenderer
      block={block}
      dimensionCode={o.dimensionCode ?? "CP"}
      isCompleted={o.isCompleted ?? false}
      onCompleteBlock={vi.fn(async () => {})}
      onSubmitQuiz={vi.fn()}
      onSubmitReflection={vi.fn()}
      onSubmitInteractive={submit}
      onLoadInteractive={async () => o.last ?? null}
    />,
  );
  return { ...view, submit };
}

export const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
export const button = (name: string | RegExp) => screen.getByRole("button", { name }) as HTMLButtonElement;
