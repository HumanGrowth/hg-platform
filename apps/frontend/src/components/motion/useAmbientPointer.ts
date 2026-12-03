"use client";

import { useEffect, type RefObject } from "react";

export type AmbientMode = "page" | "stage";

/**
 * Motor del fondo vivo (`AmbientBackdrop`): escribe CSS vars en `ref` desde un
 * `requestAnimationFrame`, sin re-render de React.
 *
 * - `page` (marketing): halo en coordenadas del viewport + parallax (`--sy`).
 * - `stage` (units): halo relativo al escenario, sin scroll. Solo con puntero
 *   fino, y el loop se detiene con la pestaña oculta o el escenario fuera de vista.
 *
 * Con `prefers-reduced-motion` no registra nada.
 */
export function useAmbientPointer(ref: RefObject<HTMLElement>, mode: AmbientMode) {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const stage = mode === "stage";

    let raf = 0;
    let y = window.scrollY;
    let tx = window.innerWidth / 2;
    let ty = window.innerHeight / 3;
    let cx = tx;
    let cy = ty;

    const onScroll = () => {
      y = window.scrollY;
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      if (stage) {
        const box = el.getBoundingClientRect();
        tx = e.clientX - box.left;
        ty = e.clientY - box.top;
      } else {
        tx = e.clientX;
        ty = e.clientY;
      }
    };
    const loop = () => {
      cx += (tx - cx) * 0.08;
      cy += (ty - cy) * 0.08;
      if (!stage) el.style.setProperty("--sy", `${y}`);
      el.style.setProperty("--cx", `${cx}px`);
      el.style.setProperty("--cy", `${cy}px`);
      raf = requestAnimationFrame(loop);
    };

    if (!stage) {
      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("pointermove", onMove, { passive: true });
      raf = requestAnimationFrame(loop);
      return () => {
        cancelAnimationFrame(raf);
        window.removeEventListener("scroll", onScroll);
        window.removeEventListener("pointermove", onMove);
      };
    }

    const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    let inView = true;
    const sync = () => {
      const active = inView && !document.hidden;
      el.dataset.paused = active ? "false" : "true"; // pausa también la deriva CSS
      cancelAnimationFrame(raf);
      if (active && finePointer) raf = requestAnimationFrame(loop);
    };
    const io = new IntersectionObserver(([entry]) => {
      inView = entry?.isIntersecting ?? true;
      sync();
    });
    io.observe(el);
    document.addEventListener("visibilitychange", sync);
    if (finePointer) window.addEventListener("pointermove", onMove, { passive: true });
    sync();
    return () => {
      cancelAnimationFrame(raf);
      io.disconnect();
      document.removeEventListener("visibilitychange", sync);
      window.removeEventListener("pointermove", onMove);
    };
  }, [ref, mode]);
}
