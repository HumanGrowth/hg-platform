import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import type { GameConfig, SortCardsConfig } from "@/lib/types";

import { button, last, press, showDynamic } from "./_render";

vi.mock("@/lib/motion/useShouldAnimate", () => ({ useShouldAnimate: () => false }));

const cards = [
  { text: "Faltan fuentes.", answer: 0, explanation: "Es concreto." },
  { text: "Nunca hago nada bien.", answer: 1, explanation: "Habla de vos." },
  { text: "Es muy largo.", answer: 0, explanation: "Dice qué ajustar." },
];
const SORT: SortCardsConfig = { eyebrow: "Clasificá", labels: ["Observación", "Veredicto"], cards };
const GAME: GameConfig = { mechanic: "sort", title: "A su lugar", timed: true, categories: ["Hoy", "Mañana", "Nunca", "Otro"], cards };

describe("sort_cards", () => {
  it("explica cada respuesta, manda los índices y repasa lo que quedó en otro grupo", async () => {
    const { submit } = showDynamic("sort_cards", SORT);
    expect(button("Siguiente").disabled).toBe(true);
    press("Observación");
    expect(screen.getByRole("status").textContent).toContain("Correcto");
    expect(button("Veredicto").disabled).toBe(true); // una respuesta por tarjeta
    press("Siguiente");
    press("Observación");
    expect(screen.getByRole("status").textContent).toContain("Va en «Veredicto»");
    expect(screen.getByText("Habla de vos.")).toBeTruthy();
    press("Siguiente");
    press("Observación");
    press("Ver resultado");
    await waitFor(() => expect(submit).toHaveBeenCalledWith({ answers: [0, 0, 0] }));
    expect(screen.getByText("2 de 3")).toBeTruthy();
    expect(screen.getByText("Para repasar").parentElement?.textContent).toContain("Nunca hago nada bien.");
  });

  it("al volver muestra el resultado guardado; si el contenido cambió, empieza de nuevo", async () => {
    const { unmount } = showDynamic("sort_cards", SORT, { isCompleted: true, last: last({ answers: [0, 1, 0] }) });
    expect(await screen.findByText("3 de 3")).toBeTruthy();
    unmount();
    showDynamic("sort_cards", SORT, { isCompleted: true, last: last({ answers: [0, 1] }) });
    expect(await screen.findByText("Tarjeta 1 de 3")).toBeTruthy();
  });
});

describe("mini juego: sort", () => {
  it("cabecera con dimensión, título, mejor marca propia y reloj que se apaga", async () => {
    showDynamic("game", GAME, { last: last({ best: 2, total: 3 }) });
    expect(await screen.findByText("Mini juego · Carrera")).toBeTruthy();
    expect(screen.getByRole("heading", { name: "A su lugar" })).toBeTruthy();
    expect(screen.getByText(/Tu mejor marca: 2 de 3/)).toBeTruthy();
    press("Ocultar el reloj");
    expect(screen.queryByTestId("clock")).toBeNull();
    expect(button("Mostrar el reloj")).toBeTruthy();
  });

  it("nunca muestra el reloj en Paz interior", async () => {
    showDynamic("game", GAME, { dimensionCode: "PI" });
    expect(await screen.findByText("Mini juego · Paz interior")).toBeTruthy();
    expect(screen.queryByTestId("clock")).toBeNull();
  });

  it("al terminar muestra la mejor marca que devuelve el servidor y permite repetir", async () => {
    const { submit } = showDynamic("game", GAME, { saved: { best: 3, score: 1, total: 3 } });
    await screen.findByText("Tarjeta 1 de 3");
    for (const next of ["Siguiente", "Siguiente", "Ver resultado"]) {
      press("Hoy");
      press(next);
    }
    await waitFor(() => expect(submit).toHaveBeenCalledWith({ answers: [0, 0, 0] }));
    expect(await screen.findByText(/Tu mejor marca: 3 de 3/)).toBeTruthy();
    press("Hacerlo de nuevo");
    expect(screen.getByText("Tarjeta 1 de 3")).toBeTruthy();
  });

  it("una marca de otra cantidad de tarjetas no se muestra", async () => {
    showDynamic("game", GAME, { last: last({ best: 9, total: 10 }) });
    await screen.findByText("Tarjeta 1 de 3");
    expect(screen.queryByText(/mejor marca/)).toBeNull();
  });
});
