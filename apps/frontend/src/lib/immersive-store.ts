import * as React from "react";
import { create } from "zustand";

/**
 * Modo inmersivo del shell: mientras una unit está abierta (apertura, player o cierre),
 * `SpatialCanvas` esconde la barra de arriba y el dock. Se cuenta por quién lo pide
 * para que dos vistas montadas a la vez no se pisen al desmontar.
 */
interface ImmersiveState {
  holders: number;
  acquire: () => void;
  release: () => void;
}

export const useImmersiveStore = create<ImmersiveState>((set) => ({
  holders: 0,
  acquire: () => set((s) => ({ holders: s.holders + 1 })),
  release: () => set((s) => ({ holders: Math.max(0, s.holders - 1) })),
}));

export const useIsImmersive = (): boolean => useImmersiveStore((s) => s.holders > 0);

/** Activa el modo inmersivo mientras el componente esté montado y `active` sea true. */
export function useImmersive(active = true): void {
  React.useEffect(() => {
    if (!active) return;
    const { acquire, release } = useImmersiveStore.getState();
    acquire();
    return release;
  }, [active]);
}
