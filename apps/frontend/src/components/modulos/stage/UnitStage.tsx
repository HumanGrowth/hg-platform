"use client";

import * as React from "react";

import { AmbientBackdrop } from "@/components/marketing/fx/AmbientBackdrop";
import { dimensionStyle } from "@/lib/dimension-styles";
import { cn } from "@/lib/utils";

import type { StageBoost, StageTheme } from "./registers";

/** ¿Ya hay un escenario arriba? Evita dibujar dos fondos (player + bloque). */
const InStageContext = React.createContext(false);
export const useInStage = () => React.useContext(InStageContext);

/**
 * Escenario común de las pantallas de una unit: fondo `surface-page` del tema +
 * `AmbientBackdrop` con el blob A en el hue de la dimensión.
 *
 * Fija `data-theme` en el contenedor: los tokens de `globals.css`/`glass.css` se
 * redefinen por selector de atributo, así que el subárbol resuelve su propio tema
 * aunque la app esté en el otro. Ojo: las variantes `dark:` de Tailwind miran a
 * cualquier ancestro, así que dentro de un escenario se usan tokens, no `dark:`.
 */
export function UnitStage({
  theme,
  dimensionCode,
  boost = "none",
  className,
  children,
  ...rest
}: {
  theme: StageTheme;
  dimensionCode?: string;
  boost?: StageBoost;
} & React.HTMLAttributes<HTMLDivElement>) {
  const nested = React.useContext(InStageContext);
  if (nested) {
    return (
      <div className={cn("relative h-full w-full", className)} {...rest}>
        {children}
      </div>
    );
  }
  return (
    <InStageContext.Provider value={true}>
      <div
        data-theme={theme}
        data-stage
        className={cn("unit-stage relative isolate h-full w-full overflow-hidden bg-surface-page text-fg", className)}
        {...rest}
      >
        <AmbientBackdrop
          variant="stage"
          hue={boost === "green" ? "var(--hg-green)" : dimensionStyle(dimensionCode).glow}
          strong={boost !== "none"}
        />
        <div className="relative z-[1] h-full w-full">{children}</div>
      </div>
    </InStageContext.Provider>
  );
}
