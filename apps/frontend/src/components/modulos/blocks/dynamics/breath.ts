import type { BreathPattern } from "@/lib/types";

export type PhaseKey = "inhale" | "topUp" | "hold" | "exhale" | "rest";
/** Duración y tamaño del orbe (0 a 1) al terminar la fase. */
export interface Phase {
  key: PhaseKey;
  seconds: number;
  size: number;
}

/** Respiración lenta: 5,5 por minuto, mitad adentro y mitad afuera. */
const SLOW_HALF = 60 / 5.5 / 2;

export const PATTERNS: Record<BreathPattern, Phase[]> = {
  box: [
    { key: "inhale", seconds: 4, size: 1 },
    { key: "hold", seconds: 4, size: 1 },
    { key: "exhale", seconds: 4, size: 0 },
    { key: "rest", seconds: 4, size: 0 },
  ],
  double_sigh: [
    { key: "inhale", seconds: 2, size: 0.75 },
    { key: "topUp", seconds: 1, size: 1 },
    { key: "exhale", seconds: 6, size: 0 },
  ],
  slow: [
    { key: "inhale", seconds: SLOW_HALF, size: 1 },
    { key: "exhale", seconds: SLOW_HALF, size: 0 },
  ],
};

export const cycleSeconds = (pattern: BreathPattern) => PATTERNS[pattern].reduce((sum, p) => sum + p.seconds, 0);

/** Fase en curso a los `elapsed` segundos de empezar. */
export function breathAt(pattern: BreathPattern, elapsed: number): { phase: Phase; cycle: number; secondsLeft: number } {
  const phases = PATTERNS[pattern];
  const total = cycleSeconds(pattern);
  const cycle = Math.floor(elapsed / total);
  let left = elapsed - cycle * total;
  for (const phase of phases) {
    if (left < phase.seconds) return { phase, cycle: cycle + 1, secondsLeft: Math.ceil(phase.seconds - left) };
    left -= phase.seconds;
  }
  return { phase: phases[phases.length - 1], cycle: cycle + 1, secondsLeft: 1 };
}
