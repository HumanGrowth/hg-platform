import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { DialogueConfig, GameConfig, ReframeConfig, TeachBackConfig } from "@/lib/types";

import { matchPercent } from "../AllocateGame";
import { flaggedIndexes, ideaAppears, normalize } from "../text";
import { button, last, press, showDynamic } from "./_render";

vi.mock("@/lib/motion/useShouldAnimate", () => ({ useShouldAnimate: () => false }));

const DIALOGUE: DialogueConfig = {
  character: "Andrés",
  turns: [
    { line: "¿Cómo venís?", replies: [{ text: "Bien", reaction: "Dale.", note: "Cierra." }, { text: "Trabado", reaction: "¿Con qué?", note: "Abre." }] },
    { line: "¿Para cuándo?", replies: [{ text: "Ya", reaction: "Mmm.", note: "Vago." }, { text: "Jueves", reaction: "Listo.", note: "Concreto." }] },
  ],
};
const REFRAME: ReframeConfig = {
  sentence: "Siempre llego tarde, nunca aprendo.", flagged_words: ["siempre", "nunca"], tags: ["Generalizar"], example: "Hoy llegué tarde.",
};
const TEACH: TeachBackConfig = {
  prompt: "Explicalo.", max_chars: 140, key_ideas: ["Línea de cierre", "Hora fija"], model_answer: "Corto a mi hora.",
};
const type = (value: string) => fireEvent.change(screen.getByRole("textbox"), { target: { value } });

describe("coincidencia de texto", () => {
  it("ignora mayúsculas, acentos y puntuación", () => {
    expect(normalize("  ¡La ESPUMA,   está! ")).toBe("la espuma esta");
    expect([...flaggedIndexes("Llego tarde a todo, siempre.".split(" "), ["a todo", "Siempre"])]).toEqual([2, 3, 4]);
  });
  it("una idea aparece con la mitad de sus palabras largas", () => {
    expect(ideaAppears("Línea de cierre", "Escribo una LINEA")).toBe(true);
    expect(ideaAppears("Línea de cierre", "Me voy de casa")).toBe(false);
    expect(ideaAppears("Sí o no", "no")).toBe(false); // palabras cortas: hacen falta todas
  });
});

describe("dialogue", () => {
  it("muestra reacción y nota de cada respuesta y guarda el recorrido", async () => {
    const { submit } = showDynamic("dialogue", DIALOGUE);
    expect(screen.queryByText("¿Para cuándo?")).toBeNull();
    press("Trabado");
    expect(screen.getByText("¿Con qué?")).toBeTruthy();
    expect(screen.getByText("Abre.")).toBeTruthy();
    press("Seguir");
    press("Ya");
    press("Terminar");
    await waitFor(() => expect(submit).toHaveBeenCalledWith({ replies: [1, 0] }));
    expect(screen.getByText("Conversación terminada.")).toBeTruthy();
  });
});

describe("reframe", () => {
  it("marca palabras, muestra las que cierran y guarda el texto propio", async () => {
    const { submit } = showDynamic("reframe", REFRAME);
    expect(button("Ver las palabras").disabled).toBe(true);
    press("Siempre");
    press("tarde,");
    expect(button("Siempre").getAttribute("aria-pressed")).toBe("true");
    press("Ver las palabras");
    expect(screen.getByText("Encontraste 1 de 2.")).toBeTruthy();
    expect(screen.getByText("Generalizar")).toBeTruthy();
    expect(screen.queryByText("Hoy llegué tarde.")).toBeNull();
    type("A veces llego tarde.");
    press("Guardar");
    await waitFor(() => expect(submit).toHaveBeenCalledWith({ marked: ["siempre", "tarde"], text: "A veces llego tarde." }));
    expect(screen.getByText("Solo lo ves vos.")).toBeTruthy();
  });

  it("al volver muestra lo que la persona escribió", async () => {
    showDynamic("reframe", REFRAME, { isCompleted: true, last: last({ marked: [], text: "Mi versión." }) });
    expect(await screen.findByText("Mi versión.")).toBeTruthy();
  });
});

describe("teach_back", () => {
  it("cuenta caracteres, detecta ideas y muestra el modelo solo al pedirlo", async () => {
    const { submit } = showDynamic("teach_back", TEACH);
    type("Dejo una línea para mañana");
    expect(screen.getByText("26 de 140")).toBeTruthy();
    expect(screen.getByText("Línea de cierre: aparece")).toBeTruthy();
    expect(screen.getByText("Hora fija: todavía no aparece")).toBeTruthy();
    press("Guardar"); // faltar una idea no impide guardar
    await waitFor(() => expect(submit).toHaveBeenCalledWith({ text: "Dejo una línea para mañana" }));
    expect(screen.queryByText("Corto a mi hora.")).toBeNull();
    press("Ver una respuesta posible");
    expect(screen.getByText("Corto a mi hora.")).toBeTruthy();
  });
});

describe("mini juegos: associate y allocate", () => {
  it("palabra puente: acepta variantes, da pista y manda los textos", async () => {
    const game: GameConfig = {
      mechanic: "associate", title: "Puente", timed: false,
      rounds: [
        { clues: ["Mar", "Café"], answer: "Espuma", accept_variants: ["la espuma"], hint: "Es blanca" },
        { clues: ["Sol", "Reloj"], answer: "Hora", accept_variants: [] },
      ],
    };
    const { submit } = showDynamic("game", game, { saved: { best: 1, score: 1, total: 2 } });
    fireEvent.click(await screen.findByRole("button", { name: "Pedir una pista" }));
    expect(screen.getByText("Es blanca")).toBeTruthy();
    type("LA ESPÚMA");
    press("Comprobar");
    expect(screen.getByText("Esa es: «Espuma».")).toBeTruthy();
    press("Siguiente");
    type("minuto");
    press("Comprobar");
    expect(screen.getByText("La palabra era «Hora».")).toBeTruthy();
    press("Ver resultado");
    await waitFor(() => expect(submit).toHaveBeenCalledWith({ texts: ["LA ESPÚMA", "minuto"] }));
    expect(await screen.findByText(/Tu mejor marca: 1 de 2/)).toBeTruthy();
  });

  const pairs: GameConfig = {
    mechanic: "associate", title: "Pares", timed: false,
    pairs: [{ left: "A1", right: "A2" }, { left: "B1", right: "B2" }, { left: "C1", right: "C2" }],
  };

  it("pares: boca abajo por defecto; la alternativa a la vista se juega igual", async () => {
    const { submit } = showDynamic("game", pairs, { saved: { best: 4, total: 3 } });
    expect(await screen.findAllByRole("button", { name: /boca abajo/ })).toHaveLength(6);
    expect(screen.queryByText("A1")).toBeNull();
    press("Jugar con las cartas a la vista");
    press("A1");
    press("B1");
    expect(screen.getByRole("status").textContent).toBe("No van juntas.");
    for (const name of ["A1", "A2", "B1", "B2", "C2", "C1"]) press(name);
    await waitFor(() => expect(submit).toHaveBeenCalledWith({ tries: 4 }));
    expect(screen.getByRole("status").textContent).toContain("en 4 intentos");
    expect(await screen.findByText(/Tu mejor marca: 4 intentos/)).toBeTruthy();
  });

  it("repartir: la suma está a la vista, no se puede pasar y compara con la fuente", async () => {
    const game: GameConfig = {
      mechanic: "allocate", title: "Semana", timed: false, total: 4, options: ["Foco", "Mails"],
      reference: { values: [3, 1], source: "Estudio X" },
    };
    const { submit } = showDynamic("game", game);
    await screen.findByText("Te quedan 4 de 4");
    expect(button("Quitar 1 a Foco").disabled).toBe(true);
    press("Sumar 1 a Foco");
    press("Sumar 1 a Foco");
    expect(button("Comparar").disabled).toBe(true);
    press("Sumar 1 a Mails");
    press("Sumar 1 a Mails");
    expect(button("Sumar 1 a Foco").disabled).toBe(true);
    press("Comparar");
    await waitFor(() => expect(submit).toHaveBeenCalledWith({ amounts: [2, 2] }));
    expect(screen.getByText("Coincidencia: 75%")).toBeTruthy();
    expect(screen.getByText("Fuente: Estudio X")).toBeTruthy();
    expect(matchPercent([5, 3, 2], [3, 5, 2], 10)).toBe(80);
  });
});
