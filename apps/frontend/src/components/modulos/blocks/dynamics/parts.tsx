"use client";

import { Check } from "lucide-react";
import * as React from "react";

import { BlockScreenLayout } from "@/components/modulos/blocks/BlockScreenLayout";
import { AccentText } from "@/components/modulos/stage/AccentText";
import { useBlockAction, type BlockAction } from "@/components/modulos/stage/block-action";
import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { getCopy } from "@/lib/i18n";
import type { InteractivePayload } from "@/lib/types";
import { cn } from "@/lib/utils";

export const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus focus-visible:ring-offset-2";

/** Borde de un campo dentro de la tarjeta. `!`: el vidrio pone un borde blanco que sobre
 * otra superficie clara no se distingue. */
export const FIELD_BORDER = "!border-border-strong";

export interface Saver {
  state: "idle" | "saving" | "saved" | "error";
  /** Guarda y devuelve lo guardado, o `null` si falló (queda «Reintentar»). */
  run: (answer: object) => Promise<InteractivePayload | null>;
  retry: () => void;
}

/** Guardado de una respuesta: nunca lanza, un error se muestra y se puede reintentar. */
export function useSaver(save: (answer: object) => Promise<InteractivePayload>): Saver {
  const [state, setState] = React.useState<Saver["state"]>("idle");
  const answer = React.useRef<object>({});
  const busy = React.useRef(false);
  async function run(next: object) {
    if (busy.current) return null;
    busy.current = true;
    answer.current = next;
    setState("saving");
    try {
      const payload = await save(next);
      setState("saved");
      return payload;
    } catch {
      setState("error");
      return null;
    } finally {
      busy.current = false;
    }
  }
  return { state, run, retry: () => void run(answer.current) };
}

/**
 * Marco común de las dinámicas: eyebrow, contenido y un solo botón primario, que dibuja el
 * player (o el propio bloque si no hay player). Mientras guarda o si falla, el primario
 * pasa a «Guardando…» o «Reintentar».
 */
export function DynamicFrame({
  eyebrow,
  dimensionCode,
  action,
  saver,
  children,
}: {
  eyebrow?: string;
  dimensionCode?: string;
  action: BlockAction | null;
  saver: Saver;
  children: React.ReactNode;
}) {
  const c = getCopy().dynamics;
  const shown: BlockAction | null =
    saver.state === "error"
      ? { label: c.retry, disabled: false, run: saver.retry }
      : saver.state === "saving"
        ? { label: c.saving, disabled: true, run: () => {} }
        : action;
  const hosted = useBlockAction(shown);
  return (
    <BlockScreenLayout dimensionCode={dimensionCode}>
      {eyebrow && <Eyebrow accent>{eyebrow}</Eyebrow>}
      {children}
      {saver.state === "error" && (
        <p role="alert" className="font-sans text-sm text-fg">
          {c.saveError}
        </p>
      )}
      {shown && !hosted && (
        <Button onClick={shown.run} disabled={shown.disabled} className="self-start">
          {shown.label}
        </Button>
      )}
    </BlockScreenLayout>
  );
}

export function Question({ id, children }: { id?: string; children: string }) {
  return (
    <p id={id} className="font-heading text-lg font-semibold leading-snug text-fg">
      <AccentText accentClassName="text-link">{children}</AccentText>
    </p>
  );
}

/** Botón de una opción de texto. Elegido = borde, fondo y tilde: nunca solo color. */
export function OptionButton({
  selected,
  className,
  children,
  ...props
}: { selected: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={cn(
        "flex min-h-12 w-full items-center justify-between gap-3 rounded-md border px-4 py-3 text-left font-sans text-sm transition-colors disabled:cursor-default",
        selected
          ? "border-hg-green bg-hg-green-100 font-semibold text-hg-green-700"
          : "glass-inset border-transparent text-fg",
        FOCUS,
        className,
      )}
      {...props}
    >
      <span>{children}</span>
      {selected && <Check size={18} strokeWidth={2} aria-hidden className="shrink-0" />}
    </button>
  );
}

/** Resultado o explicación que aparece tras responder; se anuncia al aparecer. */
export function Reveal({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div role="status" className={cn("glass-inset flex flex-col gap-2 rounded-md p-4 font-sans text-sm text-fg", className)}>
      {children}
    </div>
  );
}

/**
 * Zona de arrastre propio. El player móvil se cierra deslizando hacia abajo y escucha
 * `pointerdown` nativo: se corta acá para que los dos gestos no se mezclen. El `click` que
 * queda al soltar tampoco sube: cerca del borde, el player lo leería como «avanzar».
 */
export function DragZone({ children, className }: { children: React.ReactNode; className?: string }) {
  const ref = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = ref.current;
    const stop = (e: Event) => e.stopPropagation();
    el?.addEventListener("pointerdown", stop);
    return () => el?.removeEventListener("pointerdown", stop);
  }, []);
  return (
    <div ref={ref} className={className} onClick={(e) => e.stopPropagation()}>
      {children}
    </div>
  );
}
