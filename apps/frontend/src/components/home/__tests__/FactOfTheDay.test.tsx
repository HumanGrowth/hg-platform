import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FactOfTheDay } from "../FactOfTheDay";

function mockFacts(facts: { text: string; source?: string }[]) {
  vi.stubGlobal(
    "fetch",
    vi.fn().mockResolvedValue({ json: () => Promise.resolve({ facts }) }),
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("FactOfTheDay (AJ-A03)", () => {
  it("se presenta como un mensaje de Hugie: orbe en reposo + firma", async () => {
    mockFacts([{ text: "Dormir bien mejora la memoria.", source: "Fuente X" }]);
    const { container } = render(<FactOfTheDay />);
    expect(await screen.findByText("Dormir bien mejora la memoria.")).toBeTruthy();
    expect(screen.getByText("Hugie te cuenta")).toBeTruthy();
    const orb = container.querySelector(".hugie");
    expect(orb).not.toBeNull();
    expect(orb?.classList.contains("hugie--reposo")).toBe(true);
    // Decorativo: el mensaje ya dice que es Hugie.
    expect(orb?.getAttribute("aria-hidden")).toBe("true");
  });

  it("no muestra el badge de AI (el texto es fijo)", async () => {
    mockFacts([{ text: "Un fact." }]);
    render(<FactOfTheDay />);
    await screen.findByText("Un fact.");
    expect(screen.queryByText(/pronto/i)).toBeNull();
  });

  it("sin facts no renderiza nada", async () => {
    mockFacts([]);
    const { container } = render(<FactOfTheDay />);
    await new Promise((r) => setTimeout(r, 0));
    expect(container.firstChild).toBeNull();
  });
});
