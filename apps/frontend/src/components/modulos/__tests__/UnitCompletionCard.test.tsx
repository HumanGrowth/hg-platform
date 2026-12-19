import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { useAuthStore } from "@/lib/auth-store";
import { fillClosingMessage } from "@/lib/closing-message";
import type { LearningUnitAttempt, LearningUnitDetail, User } from "@/lib/types";

import { UnitCompletionCard } from "../UnitCompletionCard";

vi.mock("@/lib/motion/useShouldAnimate", () => ({ useShouldAnimate: () => false }));
const api = vi.hoisted(() => ({ get: vi.fn(), put: vi.fn(), path: vi.fn() }));
vi.mock("@/lib/api", () => ({
  apiGetContentFeedback: api.get,
  apiPutContentFeedback: api.put,
  apiGetMyPath: api.path,
}));

const unit: LearningUnitDetail = {
  id: "u1", slug: "u", title: "Unidad", dimension_code: "CP", pillar_code: "P1", unit_number: 3, competency_code: null,
  level_code: "L1", mentor_id: null, published_at: null, estimated_duration_seconds: 60, narrative_tone: null, keywords: null,
  blocks: [],
};
const attempt: LearningUnitAttempt = { id: "a", unit_id: "u1", started_at: null, completed_at: null, block_progress: [] };
const NEXT = { slug: "next", dimension_code: "CP", pillar_code: "P1", level_code: "L1", unit_number: 4 };

/** Deja correr promesas y timers (fake) `ms` milisegundos. */
const tick = (ms = 0) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
async function show(over: Partial<LearningUnitDetail> = {}, preview = false) {
  const r = render(<UnitCompletionCard unit={{ ...unit, ...over }} attempt={attempt} preview={preview} />);
  await tick();
  return r;
}
const thumb = (question: string, answer: "Sí" | "No") => {
  const group = screen.getByRole("group", { name: question });
  return [...group.querySelectorAll("button")].find((b) => b.getAttribute("aria-label") === answer)!;
};
const CLEAR = "¿Se entendió?";
const USEFUL = "¿Te sirve para tu trabajo?";

beforeEach(() => {
  vi.useFakeTimers();
  api.get.mockReset().mockResolvedValue(null);
  api.put.mockReset().mockResolvedValue({});
  api.path.mockReset().mockResolvedValue({ next_step: NEXT });
  useAuthStore.setState({ user: { full_name: "Ana Díaz" } as User });
});
afterEach(() => {
  vi.useRealTimers();
  useAuthStore.setState({ user: null });
});

describe("fillClosingMessage", () => {
  it.each([
    ["Bien hecho, {nombre}.", "Ana Díaz", "Bien hecho, Ana."],
    ["Bien hecho, {nombre}.", null, "Bien hecho."],
    ["{nombre}, lo lograste.", "", "Lo lograste."],
    ["{nombre}, ==frená== antes.", undefined, "==Frená== antes."],
    ["Hola {nombre}, seguimos.", null, "Hola, seguimos."],
  ])("%s + %s", (msg, name, out) => expect(fillClosingMessage(msg, name)).toBe(out));
});

describe("mensaje de Hugie", () => {
  it("closing_message con nombre y un acento", async () => {
    const { container } = await show({ closing_message: "Bien, {nombre}. ==Una prioridad== alcanza." });
    expect(container.textContent).toContain("Bien, Ana. Una prioridad alcanza.");
    expect(screen.getByText("Una prioridad").className).toContain("text-accent");
    expect(screen.getByRole("img", { name: "Hugie, celebrando" })).toBeTruthy();
    expect(screen.getByText("Unidad 3 completa · Carrera e impacto")).toBeTruthy();
  });
  it("sin closing_message usa el texto genérico", async () => {
    await show();
    expect(screen.getByText(/Terminaste esta unidad, Ana\./)).toBeTruthy();
    expect(screen.getByText("Síntesis personalizada · Próximamente")).toBeTruthy();
  });
});

describe("feedback", () => {
  it("toggle sí / no / deselección, con aria-pressed y sin rojo ni naranja", async () => {
    await show();
    const yes = thumb(CLEAR, "Sí");
    const no = thumb(CLEAR, "No");
    expect(yes.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(yes);
    expect(yes.getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(no);
    expect([yes, no].map((b) => b.getAttribute("aria-pressed"))).toEqual(["false", "true"]);
    expect(no.className).not.toMatch(/danger|orange|red/);
    fireEvent.click(no);
    expect(no.getAttribute("aria-pressed")).toBe("false");
  });

  it("varios toques → un solo PUT tras el debounce", async () => {
    await show();
    fireEvent.click(thumb(CLEAR, "Sí"));
    fireEvent.click(thumb(USEFUL, "No"));
    await tick(500);
    expect(api.put).not.toHaveBeenCalled();
    await tick(200);
    expect(api.put).toHaveBeenCalledTimes(1);
    expect(api.put).toHaveBeenCalledWith("u1", { understood: true, useful: false, comment: null });
  });

  it("el campo aparece solo con un «no» y se guarda al perder foco", async () => {
    await show();
    fireEvent.click(thumb(CLEAR, "Sí"));
    expect(screen.queryByLabelText("¿Qué le faltó? (opcional)")).toBeNull();
    fireEvent.click(thumb(USEFUL, "No"));
    const field = screen.getByLabelText("¿Qué le faltó? (opcional)");
    const hint = document.getElementById(field.getAttribute("aria-describedby")!)!;
    expect(hint.textContent).toBe("No incluyas nombres de personas.");
    expect(hint.className).toContain("text-xs"); // 12 px
    fireEvent.change(field, { target: { value: " Un ejemplo " } });
    fireEvent.blur(field);
    await tick();
    expect(api.put).toHaveBeenCalledTimes(1); // absorbe el debounce pendiente
    expect(api.put).toHaveBeenLastCalledWith("u1", { understood: true, useful: false, comment: "Un ejemplo" });
    fireEvent.click(thumb(USEFUL, "Sí"));
    expect(screen.queryByLabelText("¿Qué le faltó? (opcional)")).toBeNull();
    await tick(700);
    expect(api.put).toHaveBeenLastCalledWith("u1", { understood: true, useful: true, comment: null });
  });

  it("precarga la respuesta anterior", async () => {
    api.get.mockResolvedValue({ understood: true, useful: false, comment: "Corto", updated_at: "" });
    await show();
    expect(thumb(CLEAR, "Sí").getAttribute("aria-pressed")).toBe("true");
    expect((screen.getByLabelText("¿Qué le faltó? (opcional)") as HTMLInputElement).value).toBe("Corto");
  });

  it("si falla la red, «Siguiente unidad» sigue y se puede reintentar", async () => {
    api.get.mockRejectedValue(new Error("red"));
    api.put.mockRejectedValueOnce(new Error("red"));
    await show();
    fireEvent.click(thumb(CLEAR, "Sí"));
    await tick(700);
    expect(screen.getByText(/No se guardó/)).toBeTruthy();
    expect(thumb(CLEAR, "Sí").getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("link", { name: "Siguiente unidad" }).getAttribute("href")).toContain("/modulos");
    fireEvent.click(screen.getByRole("button", { name: "Reintentar" }));
    await tick();
    expect(screen.queryByText(/No se guardó/)).toBeNull();
  });

  it("salir antes del debounce guarda igual", async () => {
    const { unmount } = await show();
    fireEvent.click(thumb(USEFUL, "Sí"));
    unmount();
    await tick();
    expect(api.put).toHaveBeenCalledTimes(1);
  });

  it("preview: sin feedback ni llamadas", async () => {
    await show({}, true);
    expect(screen.queryByRole("group")).toBeNull();
    expect(api.get).not.toHaveBeenCalled();
  });
});

it("sin siguiente unidad, el primario es «Volver a mi ruta»", async () => {
  api.path.mockResolvedValue({ next_step: null });
  await show();
  expect(screen.queryByRole("link", { name: "Siguiente unidad" })).toBeNull();
  expect(screen.getByRole("link", { name: "Volver a mi ruta" }).className).toContain("bg-primary");
});
