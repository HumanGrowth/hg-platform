import { render } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { SpatialCanvas } from "@/components/glass/SpatialCanvas";
import { useImmersive, useImmersiveStore } from "@/lib/immersive-store";

vi.mock("next/navigation", () => ({ usePathname: () => "/modulos", useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/components/nav/UserMenu", () => ({ UserMenu: () => null }));

function Unit({ open = true }: { open?: boolean }) {
  useImmersive(open);
  return <p>unit</p>;
}

describe("modo inmersivo", () => {
  it("con una unit abierta en /modulos el shell esconde dock y barra; al cerrarla vuelven", () => {
    const shell = (child: React.ReactNode) => <SpatialCanvas>{child}</SpatialCanvas>;
    const { container, rerender } = render(shell(<Unit />));
    expect(container.querySelector("[aria-label='Human Growth — inicio']")).toBeNull();
    expect(container.querySelector("main")?.className).toContain("pt-3");
    expect(container.querySelector(".fixed.inset-x-0")).toBeNull(); // dock

    rerender(shell(<Unit open={false} />));
    expect(container.querySelector("[aria-label='Human Growth — inicio']")).not.toBeNull();
    expect(container.querySelector("main")?.className).toContain("pt-[4.5rem]");
    expect(container.querySelector(".fixed.inset-x-0")).not.toBeNull();
  });

  it("cuenta por quién lo pide: dos vistas a la vez no se pisan", () => {
    const a = render(<Unit />);
    const b = render(<Unit />);
    a.unmount();
    expect(useImmersiveStore.getState().holders).toBe(1);
    b.unmount();
    expect(useImmersiveStore.getState().holders).toBe(0);
  });
});
