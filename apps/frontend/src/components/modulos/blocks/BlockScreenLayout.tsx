"use client";

import * as React from "react";

import { DimensionMetaphor } from "@/components/modulos/DimensionMetaphor";
import { usePillarMark } from "@/components/modulos/blocks/pillar-mark-context";
import { GLASS_SURFACE } from "@/components/modulos/stage/surface";
import { UnitStage, useInStage } from "@/components/modulos/stage/UnitStage";
import { TemplateFrameContext } from "@/components/modulos/templates/frame-context";
import type { ResolvedPresentation } from "@/components/modulos/templates/style";
import { QuoteMark } from "@/components/ui/brand";
import { dimensionStyle } from "@/lib/dimension-styles";
import { useElementBox } from "@/lib/hooks/useElementBox";
import { cn } from "@/lib/utils";

/**
 * Shell full-screen compartido para los templates de bloque (TASK 3), alineado
 * con `UnitOpeningScreen`: alto completo, gradient sutil del pilar, metáfora del
 * pilar como header decorativo, tipografía y padding generosos. Centra el
 * contenido verticalmente y hace scroll suave sólo si no entra en pantalla.
 *
 * Con `presentation` (bloque con tags de plantilla social) el shell pasa a ser un
 * escenario (`UnitStage`) con el tema que resuelven el registro y `tone`. Sin `presentation` renderiza el shell clásico,
 * idéntico al de siempre.
 */
export function BlockScreenLayout({
  dimensionCode,
  children,
  className,
  presentation,
}: {
  dimensionCode?: string;
  children: React.ReactNode;
  className?: string;
  presentation?: ResolvedPresentation;
}) {
  const showPillarMark = usePillarMark();
  const inStage = useInStage();
  if (presentation) {
    return (
      <SocialFrame presentation={presentation} dimensionCode={dimensionCode} className={className}>
        {children}
      </SocialFrame>
    );
  }
  // Quiz y reflexión dentro del escenario del player: registro `vidrio`.
  if (inStage) {
    return (
      <div className="flex h-full w-full flex-col overflow-y-auto">
        <div className="mx-auto my-auto w-full max-w-xl px-4 py-6">
          <div className={cn(GLASS_SURFACE, "flex flex-col gap-6 p-5 sm:p-8", className)}>{children}</div>
        </div>
      </div>
    );
  }
  const style = dimensionStyle(dimensionCode);
  return (
    <div
      className="relative flex h-full min-h-full w-full flex-col justify-center overflow-y-auto"
      style={{
        background: `linear-gradient(180deg, color-mix(in srgb, ${style.glow} 13%, var(--bg)) 0%, var(--bg) 52%)`,
      }}
    >
      <div
        className={cn(
          "mx-auto flex w-full max-w-xl flex-col gap-6 px-6 py-10 sm:px-8 sm:py-14",
          className,
        )}
      >
        {/* Metáfora del pilar como header → identidad de la dimensión (64-80px). */}
        {showPillarMark && (
          <span aria-hidden className="shrink-0" style={{ color: style.glow }}>
            <DimensionMetaphor code={dimensionCode ?? "P3"} className="h-16 w-16 sm:h-20 sm:w-20" />
          </span>
        )}
        {children}
      </div>
    </div>
  );
}

/**
 * Marco de pieza social. FLUIDO: ocupa todo el espacio que le da el player (el
 * display decide, no el JSON) y es un `container-type: size` para que la letra y
 * los espacios de las plantillas escalen con el marco (`cqmin`). Mide su propia
 * orientación (retrato/apaisado) y la expone a las plantillas por contexto.
 * `format` es sólo el tag del autor para exportar; acá no fija el aspect-ratio.
 */
function SocialFrame({
  presentation: p,
  dimensionCode,
  className,
  children,
}: {
  presentation: ResolvedPresentation;
  dimensionCode?: string;
  className?: string;
  children: React.ReactNode;
}) {
  const [ref, box] = useElementBox<HTMLDivElement>();
  const landscape = box.orientation === "landscape";
  const frame = React.useMemo(() => ({ orientation: box.orientation, landscape }), [box.orientation, landscape]);

  return (
    <UnitStage theme={p.theme} boost={p.boost} dimensionCode={dimensionCode} className="md:rounded-glass">
      <div
        ref={ref}
        data-register={p.register}
        data-template={p.template}
        data-tone={p.tone}
        data-format={p.format}
        data-orientation={box.orientation}
        className={cn("relative flex h-full w-full flex-col overflow-hidden [container-type:size]", p.t.fg)}
      >
        {/* `quote` en una plantilla que no es Quote: marca chica decorativa arriba. */}
        {p.motif === "quote" && p.template !== "quote" && (
          <QuoteMark
            size={44}
            tone={p.accent.quote}
            className="pointer-events-none absolute right-5 top-5 opacity-60"
          />
        )}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          <div
            className={cn(
              "mx-auto my-auto flex w-full flex-col gap-[clamp(1rem,min(4.5cqmin,3.4cqh),2rem)] p-[clamp(1.25rem,min(7cqmin,5cqh),3rem)]",
              landscape ? "max-w-[72rem]" : "max-w-[46rem]",
              className,
            )}
          >
            <TemplateFrameContext.Provider value={frame}>{children}</TemplateFrameContext.Provider>
          </div>
        </div>
      </div>
    </UnitStage>
  );
}
