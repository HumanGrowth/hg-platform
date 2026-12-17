import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BlockRenderer } from "@/components/modulos/BlockRenderer";
import type { Block, RespiroConfig } from "@/lib/types";

import { breathAt, cycleSeconds } from "../breath";

const motion = vi.hoisted(() => ({ on: true }));
vi.mock("@/lib/motion/useShouldAnimate", () => ({ useShouldAnimate: () => motion.on }));

function show(config: RespiroConfig) {
  const onCompleteBlock = vi.fn(async () => {});
  const onAdvance = vi.fn();
  const block = { id: "r", position: 1, required: false, block_type: "respiro", config } as Block;
  const view = render(
    <BlockRenderer
      block={block}
      dimensionCode="PI"
      isCompleted={false}
      onCompleteBlock={onCompleteBlock}
      onSubmitQuiz={vi.fn()}
      onSubmitReflection={vi.fn()}
      onAdvance={onAdvance}
    />,
  );
  return { ...view, onCompleteBlock, onAdvance };
}
// Un tick de más: el cronómetro avanza cada 100 ms.
const wait = (seconds: number) => act(() => vi.advanceTimersByTime(seconds * 1000 + 100));
const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  motion.on = true;
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval", "performance"] });
});
afterEach(() => vi.useRealTimers());

describe("patrones de respiración", () => {
  it("caja = 16 s por ciclo, lenta ≈ 5,5 por minuto, suspiro = dos inhalaciones y una exhalación larga", () => {
    expect(cycleSeconds("box")).toBe(16);
    expect(60 / cycleSeconds("slow")).toBeCloseTo(5.5);
    expect([0, 2, 3].map((t) => breathAt("double_sigh", t).phase.key)).toEqual(["inhale", "topUp", "exhale"]);
    expect(breathAt("box", 17)).toMatchObject({ cycle: 2, secondsLeft: 3, phase: { key: "inhale" } });
  });
});

describe("Respiro", () => {
  it("respiración: no arranca sola, anuncia la fase, se pausa y completa al terminar los ciclos", () => {
    const { container, onCompleteBlock } = show({ kind: "breath", pattern: "box", cycles: 2 });
    expect(container.querySelector("[data-stage]")?.getAttribute("data-theme")).toBe("dark");
    expect(screen.getByText("Si te mareás, volvé a tu ritmo normal.")).toBeTruthy();
    wait(5);
    expect(screen.queryByText("Inhalá")).toBeNull();
    press("Empezar");
    wait(1);
    expect(screen.getByText("Inhalá").getAttribute("aria-live")).toBe("polite");
    press("Pausar");
    wait(30);
    expect(screen.getByText("Inhalá")).toBeTruthy();
    press("Seguir");
    wait(16);
    expect(screen.getByText("Ciclo 2 de 2")).toBeTruthy();
    expect(onCompleteBlock).not.toHaveBeenCalled();
    wait(16);
    expect(onCompleteBlock).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("status").textContent).toContain("Listo");
  });

  it("con movimiento reducido no hay orbe: queda la fase y la cuenta regresiva", () => {
    motion.on = false;
    show({ kind: "breath", pattern: "box", cycles: 2 });
    press("Empezar");
    wait(1);
    expect(screen.queryByTestId("breath-orb")).toBeNull();
    expect(screen.getByText("Inhalá")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
  });

  it("«Saltar» siempre está y no completa el bloque", () => {
    const { onAdvance, onCompleteBlock } = show({ kind: "grounding", steps: ["a", "b", "c"] });
    press("Saltar");
    expect(onAdvance).toHaveBeenCalled();
    expect(onCompleteBlock).not.toHaveBeenCalled();
  });

  it("contemplación: acento, cuenta regresiva y audio con controles", () => {
    const { container, onCompleteBlock } = show({
      kind: "contemplation", question: "¿Qué ==depende== de vos?", seconds: 90, audio_url: "https://cdn.test/a.mp3",
    });
    expect(screen.getByText("depende").hasAttribute("data-accent")).toBe(true);
    expect(container.querySelector("audio")?.controls).toBe(true);
    expect(screen.getByText("1:30")).toBeTruthy();
    press("Empezar");
    wait(90);
    expect(onCompleteBlock).toHaveBeenCalledTimes(1);
  });

  it("grounding cuenta 5-4-3-2-1 al tocar", () => {
    const { onCompleteBlock } = show({ kind: "grounding", steps: ["ves", "tocás", "oís", "olés", "saboreás"] });
    for (const n of ["5", "4", "3", "2"]) {
      expect(screen.getByText(n)).toBeTruthy();
      press("Siguiente");
    }
    expect(screen.getByText("saboreás")).toBeTruthy();
    press("Terminar");
    expect(onCompleteBlock).toHaveBeenCalledTimes(1);
  });

  it("ensayo: el tiempo no avanza el paso, lo avanza la persona", () => {
    const { onCompleteBlock } = show({
      kind: "rehearsal", steps: [{ title: "Antes", prompt: "Entrás a la sala." }, { title: "Durante", prompt: "Abrís vos." }],
    });
    wait(60);
    expect(screen.getByText("Entrás a la sala.")).toBeTruthy();
    press("Siguiente");
    expect(screen.getByText("Abrís vos.")).toBeTruthy();
    press("Terminar");
    expect(onCompleteBlock).toHaveBeenCalledTimes(1);
  });
});
