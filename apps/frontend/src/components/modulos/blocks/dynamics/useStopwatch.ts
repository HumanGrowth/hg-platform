"use client";

import * as React from "react";

const TICK_MS = 100;

/** Cronómetro con pausa. Mide tiempo real: un tick atrasado no lo desajusta. */
export function useStopwatch(limitSeconds: number) {
  const [elapsed, setElapsed] = React.useState(0);
  const [running, setRunning] = React.useState(false);
  const done = elapsed >= limitSeconds;

  React.useEffect(() => {
    if (!running || done) return;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      const delta = (now - last) / 1000;
      last = now;
      setElapsed((e) => Math.min(limitSeconds, e + delta));
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [running, done, limitSeconds]);

  return {
    elapsed,
    running: running && !done,
    done,
    toggle: () => setRunning((r) => !r),
    restart: () => {
      setElapsed(0);
      setRunning(true);
    },
  };
}
