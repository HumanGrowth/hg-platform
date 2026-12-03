import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import AdminContenidoPage from "../page";

vi.mock("@/components/SuperadminGate", () => ({ SuperadminGate: ({ children }: { children: React.ReactNode }) => children }));
const api = vi.hoisted(() => ({ summary: vi.fn(), list: vi.fn(), detail: vi.fn(), update: vi.fn() }));
vi.mock("@/lib/api", () => ({
  apiAdminContentFeedbackSummary: api.summary,
  apiListModulosByDimension: api.list,
  apiGetModulo: api.detail,
  apiAdminUpdateUnitTexts: api.update,
}));

const ITEM = {
  unit_id: "u1", slug: "foco", title: "Elegí tu foco", dimension_code: "CP", level_code: "L1", pillar_code: "P1", unit_number: 2,
  responses: 4, understood_yes: 4, understood_no: 0, useful_yes: 1, useful_no: 3, comments: [{ text: "Muy largo", date: "2026-12-01" }],
};

beforeEach(() => {
  api.summary.mockReset().mockResolvedValue([ITEM]);
  api.list.mockReset().mockResolvedValue([]);
  api.detail.mockReset().mockResolvedValue({ id: "u1", title: ITEM.title, closing_message: null, title_emphasis: null });
  api.update.mockReset().mockResolvedValue({});
});

describe("/admin/contenido", () => {
  it("resume por unidad, filtra y muestra los comentarios", async () => {
    render(<AdminContenidoPage />);
    expect(await screen.findByText("25 % (1 de 4)")).toBeTruthy();
    expect(screen.getByText("100 % (4 de 4)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Ver 1 comentarios/ }));
    expect(screen.getByText("Muy largo")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Nivel"), { target: { value: "L2" } });
    await waitFor(() => expect(api.summary).toHaveBeenLastCalledWith({ level_code: "L2" }));
  });

  it("edita textos: valida el acento y previsualiza {nombre}", async () => {
    render(<AdminContenidoPage />);
    fireEvent.click(await screen.findByRole("button", { name: "Editar textos de Elegí tu foco" }));
    const emphasis = await screen.findByLabelText("Acento del título (opcional)");
    fireEvent.change(emphasis, { target: { value: "otra cosa" } });
    expect((screen.getByRole("button", { name: "Guardar" }) as HTMLButtonElement).disabled).toBe(true);
    fireEvent.change(emphasis, { target: { value: "foco" } });
    fireEvent.change(screen.getByLabelText("Despedida de Hugie (opcional)"), { target: { value: "Bien, {nombre}." } });
    expect(screen.getByText("Bien, Ana.")).toBeTruthy();
    expect(screen.getByText("foco").dataset.accent).toBeDefined();
    fireEvent.click(screen.getByRole("button", { name: "Guardar" }));
    await waitFor(() =>
      expect(api.update).toHaveBeenCalledWith("u1", { closing_message: "Bien, {nombre}.", title_emphasis: "foco" }),
    );
  });
});
