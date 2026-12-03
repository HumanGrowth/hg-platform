"use client";

import * as React from "react";

/** Acción principal de un bloque interactivo («Enviar»), que el player dibuja abajo. */
export interface BlockAction {
  label: string;
  disabled: boolean;
  run: () => void;
}

const Ctx = React.createContext<((a: BlockAction | null) => void) | null>(null);

export const BlockActionProvider = Ctx.Provider;

/**
 * Publica la acción del bloque en el player. Devuelve `true` si hay un player que la
 * dibuja (el bloque esconde su botón); sin player (preview, tests) devuelve `false`.
 */
export function useBlockAction(action: BlockAction | null): boolean {
  const publish = React.useContext(Ctx);
  const run = React.useRef(action?.run);
  run.current = action?.run;
  const label = action?.label;
  const disabled = action?.disabled ?? false;
  React.useEffect(() => {
    if (!publish) return;
    publish(label === undefined ? null : { label, disabled, run: () => run.current?.() });
    return () => publish(null);
  }, [publish, label, disabled]);
  return publish !== null;
}
