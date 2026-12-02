import { DIMENSION_HEX } from "@/lib/brand-colors";

export type CareerPathCode = "P1" | "P2" | "P3" | "P4" | "P5" | "P6";

export type RadarValues = Partial<Record<CareerPathCode, number>>;

export const PILLAR_LABEL: Record<CareerPathCode, string> = {
  P1: "Carrera",
  P2: "Propósito",
  P3: "Relaciones",
  P4: "Salud",
  P5: "Paz",
  P6: "Estabilidad",
};

/** Hue por dimensión para los badges de eje. */
export const PILLAR_HEX = DIMENSION_HEX;
