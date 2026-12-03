"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";

import { useAmbientPointer } from "@/components/motion/useAmbientPointer";

/**
 * Fondo vivo: 3 blobs de color difuminados y un halo suave que sigue al cursor
 * (solo puntero fino). Todo con transforms y sin re-render de React. Reduced
 * motion: estático.
 *
 * - `page` (default): sitio público. Fijo a pantalla completa, con parallax.
 * - `stage`: escenario de una unit (`UnitStage`). Absoluto dentro del contenedor,
 *   a escala del marco, con deriva lenta; `hue` es el color del blob A.
 */
export function AmbientBackdrop({
  variant = "page",
  hue,
  strong = false,
}: {
  variant?: "page" | "stage";
  /** Valor CSS del blob A (solo `stage`), p. ej. `var(--dimension-p1)`. */
  hue?: string;
  /** Refuerza el blob A (solo `stage`). */
  strong?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  useAmbientPointer(root, variant);

  // El halo del escenario solo se monta con mouse y movimiento permitido (se decide en cliente).
  const [halo, setHalo] = useState(false);
  useEffect(() => {
    if (variant !== "stage") return;
    setHalo(
      window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
    );
  }, [variant]);

  if (variant === "stage") {
    return (
      <div
        ref={root}
        aria-hidden
        data-strong={strong || undefined}
        className="fx-ambient fx-stage pointer-events-none absolute inset-0 z-0 overflow-hidden"
        style={{ "--fx-hue": hue } as CSSProperties}
      >
        <div className="fx-blob fx-blob-a" />
        <div className="fx-blob fx-blob-b" />
        <div className="fx-blob fx-blob-c" />
        {halo && <div className="fx-cursor-glow" />}
      </div>
    );
  }

  return (
    <div ref={root} aria-hidden className="fx-ambient pointer-events-none fixed inset-0 -z-[1] overflow-hidden">
      <div className="fx-blob fx-blob-a" />
      <div className="fx-blob fx-blob-b" />
      <div className="fx-blob fx-blob-c" />
      <div className="fx-cursor-glow" />
    </div>
  );
}
