import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import type { PerspectiveConfig, PredictRevealConfig, ScenarioConfig, SpectrumConfig } from "@/lib/types";

import { button, last, press, showDynamic } from "./_render";

const COMMITMENT = { if_options: ["Abro el chat tarde", "Me escriben"], then_options: ["Cierro", "Espero"], allow_custom: true };
const PREDICT: PredictRevealConfig = {
  question: "¿Cuántas se podían ==evitar==?", value: 79, explanation: "Casi todas.",
  citation: { text: "Encuesta", source: "WEF, 2025", year: 2025, doi_or_url: "https://x.test", tier: "observational" },
};
const SCENARIO: ScenarioConfig = {
  situation: "Llega un mail.", character: "Seba",
  options: [{ text: "Contestar", consequence: "Te quedás." }, { text: "Esperar", consequence: "Nadie lo nota." }],
};
const PERSPECTIVE: PerspectiveConfig = {
  message: "¿Tenés un minuto?", from: "Andrés", emotions: ["Apuro", "Duda", "Calma", "Enojo"], max_pick: 2, lesson: "Preguntá antes.",
};
const SPECTRUM: SpectrumConfig = { question: "¿Cuándo termina tu día?", left: "A la hora", right: "Nunca" };

const slide = (value: number) => fireEvent.change(screen.getByRole("slider"), { target: { value: String(value) } });

describe("commitment", () => {
  it("guarda el par elegido y avisa que quedó en el plan de acción", async () => {
    const { submit } = showDynamic("commitment", COMMITMENT);
    press("Abro el chat tarde");
    expect(button("Abro el chat tarde").getAttribute("aria-pressed")).toBe("true");
    expect(button("Guardar en mi plan").disabled).toBe(true);
    press("Cierro");
    press("Guardar en mi plan");
    expect(await screen.findByText("Quedó en tu plan de acción.")).toBeTruthy();
    expect(submit).toHaveBeenCalledWith({ situation: "Abro el chat tarde", action: "Cierro" });
  });

  it("acepta un texto propio solo si el contenido lo permite", async () => {
    const { submit, unmount } = showDynamic("commitment", COMMITMENT);
    press("Me escriben");
    fireEvent.click(screen.getAllByRole("button", { name: "Escribir el mío" })[1]);
    expect(button("Guardar en mi plan").disabled).toBe(true);
    fireEvent.change(screen.getByRole("textbox"), { target: { value: "  Aviso mañana " } });
    press("Guardar en mi plan");
    await waitFor(() => expect(submit).toHaveBeenCalledWith({ situation: "Me escriben", action: "Aviso mañana" }));
    unmount();
    showDynamic("commitment", { ...COMMITMENT, allow_custom: false });
    expect(screen.queryByRole("button", { name: "Escribir el mío" })).toBeNull();
  });
});

describe("predict_reveal", () => {
  it("no muestra el dato hasta predecir; después, dato, predicción y fuente", async () => {
    const { submit } = showDynamic("predict_reveal", PREDICT);
    expect(screen.queryByText("79%")).toBeNull();
    expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toBe("50%");
    slide(30);
    press("Ver el dato");
    await waitFor(() => expect(submit).toHaveBeenCalledWith({ guess: 30 }));
    expect(screen.getByText("79%")).toBeTruthy();
    expect(screen.getByText("30%")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Ver fuente" }).getAttribute("href")).toBe("https://x.test");
  });
});

describe("scenario", () => {
  it("muestra la consecuencia de lo elegido, sin nota, y deja probar otra", async () => {
    const { submit } = showDynamic("scenario", SCENARIO);
    expect(button("Ver qué pasa").disabled).toBe(true);
    press("Esperar");
    press("Ver qué pasa");
    await waitFor(() => expect(submit).toHaveBeenCalledWith({ option: 1 }));
    expect(screen.getByText("Nadie lo nota.")).toBeTruthy();
    expect(screen.queryByText("Te quedás.")).toBeNull();
    press("Probar otra opción");
    expect(button("Contestar").disabled).toBe(false);
  });

  it("una opción guardada que ya no existe no rompe la pantalla", async () => {
    showDynamic("scenario", SCENARIO, { isCompleted: true, last: last({ option: 9 }) });
    expect((await screen.findByRole("button", { name: "Ver qué pasa" })).hasAttribute("disabled")).toBe(true);
  });
});

describe("perspective", () => {
  it("respeta max_pick y muestra la lección", async () => {
    const { submit } = showDynamic("perspective", PERSPECTIVE);
    expect(screen.getByText("Mensaje de Andrés")).toBeTruthy();
    press("Apuro");
    press("Duda");
    expect(button("Calma").disabled).toBe(true);
    press("Duda");
    press("Calma");
    press("Ver la otra mirada");
    await waitFor(() => expect(submit).toHaveBeenCalledWith({ picks: [0, 2] }));
    expect(screen.getByText("Preguntá antes.")).toBeTruthy();
    expect(screen.getByText("Elegiste: Apuro, Calma")).toBeTruthy();
  });
});

describe("spectrum", () => {
  it("muestra la marca anterior con su fecha y guarda la nueva", async () => {
    const { submit } = showDynamic("spectrum", SPECTRUM, { last: last({ value: 80 }) });
    expect(await screen.findByText("La vez anterior, 1 de diciembre de 2026: 80 de 100.")).toBeTruthy();
    expect(screen.getByTestId("ghost-mark")).toBeTruthy();
    expect(screen.getByText("Solo lo ves vos.")).toBeTruthy();
    slide(35);
    expect(screen.getByRole("slider").getAttribute("aria-valuetext")).toBe("35 de 100, entre «A la hora» y «Nunca»");
    press("Marcar");
    expect(await screen.findByText("Guardado. Hoy te marcaste en 35 de 100.")).toBeTruthy();
    expect(submit).toHaveBeenCalledWith({ value: 35 });
  });

  it("la primera vez no hay marca anterior", async () => {
    showDynamic("spectrum", { ...SPECTRUM, note: "Nota del equipo." });
    expect(await screen.findByText("Nota del equipo.")).toBeTruthy();
    expect(screen.queryByTestId("ghost-mark")).toBeNull();
  });
});
