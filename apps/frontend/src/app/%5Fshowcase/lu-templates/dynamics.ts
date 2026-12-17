import type { Block, DynamicBlockType, GameConfig, RespiroConfig, SortCardsConfig } from "@/lib/types";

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
  dyn<SortCardsConfig>("sort_cards", {
    eyebrow: "Clasificá",
    labels: ["Observación", "Veredicto"],
    cards: [
      { text: "Faltan las fuentes en la tabla 2.", answer: 0, explanation: "Señala algo concreto que se puede corregir." },
      { text: "Nunca hago nada bien.", answer: 1, explanation: "Habla de vos, no del trabajo, y no dice qué cambiar." },
      { text: "El resumen ejecutivo es muy largo.", answer: 0, explanation: "Apunta a una parte y deja claro qué ajustar." },
    ],
  }),
  dyn<GameConfig>("game", {
    eyebrow: "Cuatro cajones",
    mechanic: "sort",
    title: "¿Qué hacés con esto?",
    timed: true,
    categories: ["Hacerlo ya", "Agendarlo", "Delegarlo", "Soltarlo"],
    cards: [
      { text: "Tu cliente espera una respuesta que vence hoy.", answer: 0, explanation: "Importa y tiene fecha: va primero." },
      { text: "Preparar la revisión del mes que viene.", answer: 1, explanation: "Importa, pero hoy no: ponele día y hora." },
      { text: "Reenviar un archivo que ya está en la carpeta.", answer: 2, explanation: "Es rápido y no te necesita a vos." },
    ],
  }),
];
