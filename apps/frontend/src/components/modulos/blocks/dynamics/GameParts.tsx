"use client";

import { Timer, TimerOff } from "lucide-react";
import * as React from "react";

import { Eyebrow } from "@/components/ui/eyebrow";
import { HexIcon } from "@/components/ui/hex-icon";
import { dimensionShortName, driveToCareerPath } from "@/lib/dimension-styles";
import { getCopy } from "@/lib/i18n";
import type { GameConfig, InteractiveLast, InteractivePayload } from "@/lib/types";
import { cn } from "@/lib/utils";

import { FOCUS, type Saver } from "./parts";

/** En Paz interior un reloj va en contra de lo que se practica: no se muestra nunca. */
const NO_CLOCK_PILLAR = "P5";

/** Marca guardada, si se puede comparar con la partida actual. */
export function bestOf(last: InteractiveLast | null, total: number): number | null {
  const { best, total: savedTotal } = last?.payload ?? {};
  return typeof best === "number" && savedTotal === total ? best : null;
}

/** Mejor marca entre la guardada antes y la que devuelve el servidor al terminar. */
export function useBest(last: InteractiveLast | null, total: number, saver: Saver) {
  const [best, setBest] = React.useState(() => bestOf(last, total));
  async function submit(answer: object) {
    const payload: InteractivePayload | null = await saver.run(answer);
    if (typeof payload?.best === "number") setBest(payload.best);
  }
  return { best, submit };
}

export function GameHeader({
  config,
  dimensionCode,
  best,
  running,
}: {
  config: Pick<GameConfig, "title" | "timed">;
  dimensionCode?: string;
  best: string | null;
  /** El reloj corre solo mientras se juega. */
  running: boolean;
}) {
  const c = getCopy().dynamics.game;
  const pillar = driveToCareerPath(dimensionCode);
  return (
    <header className="flex flex-col gap-2">
      <div className="flex items-center gap-3">
        <HexIcon pillar={pillar} size={40} alt="" />
        <Eyebrow className="flex-1">
          {c.label} · {dimensionShortName(pillar)}
        </Eyebrow>
        {config.timed && pillar !== NO_CLOCK_PILLAR && <Clock running={running} />}
      </div>
      <h2 className="font-heading text-xl font-semibold leading-snug text-fg">{config.title}</h2>
      {best !== null && (
        <p className="font-sans text-sm tabular-nums text-fg-muted">
          {c.best.replace("{score}", best)} · {c.private}
        </p>
      )}
    </header>
  );
}

function Clock({ running }: { running: boolean }) {
  const c = getCopy().dynamics.game;
  const [visible, setVisible] = React.useState(true);
  const [seconds, setSeconds] = React.useState(0);
  React.useEffect(() => {
    if (!running) return;
    setSeconds(0);
    const start = performance.now();
    const timer = setInterval(() => setSeconds(Math.floor((performance.now() - start) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [running]);
  const Icon = visible ? Timer : TimerOff;
  return (
    <button
      type="button"
      onClick={() => setVisible((v) => !v)}
      aria-label={visible ? c.hideClock : c.showClock}
      className={cn(
        "glass-inset flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-full px-3 font-sans text-sm tabular-nums text-fg",
        FOCUS,
      )}
    >
      <Icon size={18} strokeWidth={1.8} aria-hidden />
      {visible && (
        <span data-testid="clock">
          {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
        </span>
      )}
    </button>
  );
}
