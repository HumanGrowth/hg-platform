"use client";

import * as React from "react";

import { AccentText } from "@/components/modulos/stage/AccentText";
import { Button } from "@/components/ui/button";
import { Eyebrow } from "@/components/ui/eyebrow";
import { dimensionStyle } from "@/lib/dimension-styles";
import { getCopy } from "@/lib/i18n";
import { useShouldAnimate } from "@/lib/motion/useShouldAnimate";
import type { RespiroConfig } from "@/lib/types";
import { cn } from "@/lib/utils";

import { breathAt, cycleSeconds } from "./breath";
import { FOCUS } from "./parts";
import type { DynamicViewProps } from "./registry";
import { useStopwatch } from "./useStopwatch";

/** Tiempo sugerido por paso del ensayo. Solo orienta: se avanza al tocar. */
const REHEARSAL_STEP_SECONDS = 20;

type Kind<K extends RespiroConfig["kind"]> = Extract<RespiroConfig, { kind: K }>;

/**
 * Respiro: pausa guiada y opcional (registro `pausa`, siempre oscuro). No guarda
 * respuestas, solo si se terminó. El texto lo pone el contenido; la plataforma agrega
 * únicamente la nota de mareo en la respiración.
 */
export function RespiroView({ config, dimensionCode, complete, onAdvance }: DynamicViewProps<RespiroConfig>) {
  const c = getCopy().dynamics.respiro;
  const [finished, setFinished] = React.useState(false);

  const finish = React.useCallback(() => {
    setFinished(true);
    complete().catch(() => {}); // es opcional: sin conexión no se insiste
    // `complete` cambia en cada render del player; la pausa termina una sola vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex h-full w-full flex-col overflow-y-auto px-5 py-4 text-fg">
      <div className="flex min-h-11 items-center justify-between gap-3">
        <Eyebrow>{config.eyebrow}</Eyebrow>
        {onAdvance && !finished && (
          <button
            type="button"
            onClick={onAdvance}
            className={cn("glass-inset min-h-11 rounded-full px-5 font-sans text-sm font-semibold text-fg", FOCUS)}
          >
            {c.skip}
          </button>
        )}
      </div>
      <div className="mx-auto my-auto flex w-full max-w-md flex-col items-center gap-7 py-6 text-center">
        {config.kind === "breath" && <Breath config={config} dimensionCode={dimensionCode} onFinish={finish} />}
        {config.kind === "contemplation" && <Contemplation config={config} onFinish={finish} />}
        {config.kind === "grounding" && <Grounding steps={config.steps} finished={finished} onFinish={finish} />}
        {config.kind === "rehearsal" && <Rehearsal steps={config.steps} finished={finished} onFinish={finish} />}
        <p role="status" className="min-h-6 font-heading text-base text-fg">
          {finished && c.done}
        </p>
      </div>
    </div>
  );
}

type Watch = ReturnType<typeof useStopwatch>;

/** Empezar, pausar o seguir; al terminar no queda ningún control. */
function WatchButton({ watch }: { watch: Watch }) {
  const c = getCopy().dynamics.respiro;
  if (watch.done) return null;
  const started = watch.elapsed > 0 || watch.running;
  return (
    <Button variant={started ? "secondary" : "primary"} onClick={watch.toggle}>
      {watch.running ? c.pause : started ? c.resume : c.start}
    </Button>
  );
}

function useFinish(done: boolean, onFinish: () => void) {
  React.useEffect(() => {
    if (done) onFinish();
  }, [done, onFinish]);
}

function Breath({
  config,
  dimensionCode,
  onFinish,
}: {
  config: Kind<"breath">;
  dimensionCode?: string;
  onFinish: () => void;
}) {
  const c = getCopy().dynamics.respiro;
  const shouldAnimate = useShouldAnimate();
  const watch = useStopwatch(cycleSeconds(config.pattern) * config.cycles);
  useFinish(watch.done, onFinish);

  const started = watch.elapsed > 0 || watch.running;
  const { phase, cycle, secondsLeft } = breathAt(config.pattern, watch.elapsed);
  const active = started && !watch.done;
  const glow = dimensionStyle(dimensionCode).glow;

  return (
    <>
      <div className="relative flex h-60 w-60 items-center justify-center">
        {shouldAnimate && (
          <div
            aria-hidden
            data-testid="breath-orb"
            className="absolute inset-0 rounded-full"
            style={{
              background: `radial-gradient(circle, color-mix(in srgb, ${glow} 70%, transparent) 0%, color-mix(in srgb, ${glow} 25%, transparent) 60%, transparent 72%)`,
              transform: `scale(${0.55 + 0.45 * (watch.running ? phase.size : 0)})`,
              transition: `transform ${watch.running ? phase.seconds : 0.6}s ease-in-out`,
            }}
          />
        )}
        <div className="relative flex flex-col items-center gap-1">
          <p aria-live="polite" className="font-heading text-2xl font-semibold text-fg">
            {active && c.phases[phase.key]}
          </p>
          {active && (
            <span aria-hidden className="font-sans text-lg tabular-nums text-fg">
              {secondsLeft}
            </span>
          )}
        </div>
      </div>
      <p className="font-sans text-sm tabular-nums text-fg-muted">
        {c.cycle
          .replace("{n}", String(Math.min(cycle, config.cycles)))
          .replace("{total}", String(config.cycles))}
      </p>
      <WatchButton watch={watch} />
      <p className="font-sans text-xs text-fg-muted">{c.dizzy}</p>
    </>
  );
}

function Contemplation({ config, onFinish }: { config: Kind<"contemplation">; onFinish: () => void }) {
  const watch = useStopwatch(config.seconds);
  useFinish(watch.done, onFinish);
  const left = Math.ceil(config.seconds - watch.elapsed);
  return (
    <>
      <p className="font-heading text-2xl font-semibold leading-snug text-fg">
        <AccentText accentClassName="text-hg-amber">{config.question}</AccentText>
      </p>
      <Ring progress={watch.elapsed / config.seconds}>
        {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
      </Ring>
      <WatchButton watch={watch} />
      {config.audio_url && (
        // Sin <track>: la pregunta ya está en pantalla y el audio es un acompañamiento.
        // eslint-disable-next-line jsx-a11y/media-has-caption
        <audio controls preload="none" src={config.audio_url} aria-label={config.question.replace(/==/g, "")} className="w-full" />
      )}
    </>
  );
}

function Grounding({ steps, finished, onFinish }: { steps: string[]; finished: boolean; onFinish: () => void }) {
  const c = getCopy().dynamics.respiro;
  const [index, setIndex] = React.useState(0);
  const isLast = index === steps.length - 1;
  return (
    <>
      <div aria-live="polite" className="flex flex-col items-center gap-3">
        <span className="font-heading text-6xl font-semibold tabular-nums text-hg-amber">{steps.length - index}</span>
        <p className="font-heading text-xl leading-snug text-fg">{steps[index]}</p>
      </div>
      {!finished && (
        <Button onClick={() => (isLast ? onFinish() : setIndex(index + 1))}>{isLast ? c.finish : c.next}</Button>
      )}
    </>
  );
}

function Rehearsal({
  steps,
  finished,
  onFinish,
}: {
  steps: Kind<"rehearsal">["steps"];
  finished: boolean;
  onFinish: () => void;
}) {
  const c = getCopy().dynamics.respiro;
  const [index, setIndex] = React.useState(0);
  const { elapsed, restart } = useStopwatch(REHEARSAL_STEP_SECONDS);
  const isLast = index === steps.length - 1;
  // El anillo arranca solo con cada paso; al llenarse no pasa nada, la persona decide.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  React.useEffect(() => restart(), [index]);
  return (
    <>
      <ol className="flex w-full flex-col gap-4 text-left">
        {steps.map((s, i) => {
          const current = i === index && !finished;
          return (
            <li
              key={i}
              aria-current={current ? "step" : undefined}
              className={cn(
                "border-l-2 pl-4",
                current ? "border-hg-amber" : i < index || finished ? "border-hg-green" : "border-border",
              )}
            >
              <p className={cn("font-heading text-base font-semibold", current ? "text-fg" : "text-fg-muted")}>{s.title}</p>
              {current && <p className="mt-1 font-sans text-base text-fg">{s.prompt}</p>}
            </li>
          );
        })}
      </ol>
      {!finished && (
        <>
          <Ring progress={elapsed / REHEARSAL_STEP_SECONDS} small>
            <span className="sr-only">
              {c.step.replace("{n}", String(index + 1)).replace("{total}", String(steps.length))}
            </span>
          </Ring>
          <Button onClick={() => (isLast ? onFinish() : setIndex(index + 1))}>{isLast ? c.finish : c.next}</Button>
        </>
      )}
    </>
  );
}

/** Anillo de avance. Decorativo: el dato va en el texto del centro. */
function Ring({ progress, small = false, children }: { progress: number; small?: boolean; children: React.ReactNode }) {
  const r = 46;
  const length = 2 * Math.PI * r;
  return (
    <div className={cn("relative flex items-center justify-center", small ? "h-14 w-14" : "h-36 w-36")}>
      <svg aria-hidden viewBox="0 0 100 100" className="absolute inset-0 -rotate-90">
        <circle cx="50" cy="50" r={r} fill="none" strokeWidth="4" className="stroke-border" />
        <circle
          cx="50"
          cy="50"
          r={r}
          fill="none"
          strokeWidth="4"
          strokeLinecap="round"
          strokeDasharray={length}
          strokeDashoffset={length * (1 - Math.min(1, progress))}
          className="stroke-hg-amber"
        />
      </svg>
      <span className="relative font-sans text-xl tabular-nums text-fg">{children}</span>
    </div>
  );
}
