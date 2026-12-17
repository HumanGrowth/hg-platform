import type { Block, DynamicBlockType, RespiroConfig } from "@/lib/types";

/** Ejemplos de cada dinámica (ADR-0019) para `?unit=dynamics&block=N`. */
function dyn<C extends object>(block_type: DynamicBlockType, config: C): Block {
  return { id: `d-${block_type}-${JSON.stringify(config).length}`, position: 1, required: false, block_type, config };
}

export const DYNAMICS: Block[] = [
  dyn<RespiroConfig>("respiro", { eyebrow: "Respiro", kind: "breath", pattern: "box", cycles: 4 }),
  dyn<RespiroConfig>("respiro", {
    eyebrow: "Una pausa",
    kind: "contemplation",
    question: "¿Qué parte de este día ==depende== de vos?",
    seconds: 60,
  }),
  dyn<RespiroConfig>("respiro", {
    eyebrow: "Volvé acá",
    kind: "grounding",
    steps: [
      "Cinco cosas que podés ver",
      "Cuatro que podés tocar",
      "Tres que podés oír",
      "Dos que podés oler",
      "Una que podés saborear",
    ],
  }),
  dyn<RespiroConfig>("respiro", {
    eyebrow: "Ensayá la charla",
    kind: "rehearsal",
    steps: [
      { title: "Antes", prompt: "Entrás a la sala. ¿Qué es lo primero que vas a decir?" },
      { title: "Durante", prompt: "Te hacen una pregunta difícil. Tomate un segundo antes de contestar." },
      { title: "Después", prompt: "Salís de la sala. ¿Qué te gustaría haber dicho?" },
    ],
  }),
];
