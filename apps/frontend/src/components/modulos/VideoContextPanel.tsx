"use client";

import { ListVideo } from "lucide-react";
import * as React from "react";

import { GLASS_SURFACE } from "@/components/modulos/stage/surface";
import { Eyebrow } from "@/components/ui/eyebrow";
import type { Chapter, LearningUnitDetail, VideoBlock } from "@/lib/types";
import { cn } from "@/lib/utils";

function fmt(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/**
 * Columna izquierda del video en escritorio: de qué trata, cuánto dura, capítulos (con
 * salto) y transcripción plegable. Solo muestra lo que trae el contenido.
 */
export function VideoContextPanel({
  unit,
  block,
  index,
  currentTime,
  onSeek,
  className,
}: {
  unit: LearningUnitDetail;
  block: VideoBlock;
  index: number;
  currentTime: number;
  onSeek: ((seconds: number) => void) | null;
  className?: string;
}) {
  const chapters: Chapter[] = block.chapters ?? [];
  const active = chapters.reduce<Chapter | null>((acc, c) => (currentTime >= c.start_sec ? c : acc), null);
  return (
    <aside aria-label="Sobre este video" className={cn(GLASS_SURFACE, "flex min-h-0 flex-col gap-4 overflow-y-auto p-4", className)}>
      <div className="flex flex-col gap-1.5">
        <Eyebrow className="text-link">
          {block.eyebrow_label || "Video"} · Paso {index + 1} de {unit.blocks.length}
        </Eyebrow>
        <h2 className="font-heading text-base font-semibold leading-snug text-fg">{unit.title}</h2>
        {block.duration_seconds > 0 && (
          <p className="font-sans text-sm text-fg-muted">Duración {fmt(block.duration_seconds)}</p>
        )}
      </div>

      {chapters.length > 0 && (
        <section aria-labelledby="video-chapters" className="flex flex-col gap-1">
          <h3 id="video-chapters" className="flex items-center gap-2 font-heading text-sm font-semibold text-fg">
            <ListVideo size={16} strokeWidth={1.8} aria-hidden /> Capítulos
          </h3>
          <ol className="flex flex-col">
            {chapters.map((c) => {
              const current = active === c;
              return (
                <li key={c.start_sec}>
                  <button
                    type="button"
                    disabled={!onSeek}
                    onClick={() => onSeek?.(c.start_sec)}
                    aria-current={current ? "true" : undefined}
                    className={cn(
                      "flex min-h-11 w-full items-center gap-3 rounded-md px-2 text-left font-sans text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus",
                      current ? "glass-inset font-semibold text-fg" : "glass-hover-bg text-fg-muted",
                    )}
                  >
                    <span className="w-10 shrink-0 tabular-nums">{fmt(c.start_sec)}</span>
                    <span className="min-w-0">{c.label}</span>
                  </button>
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {block.transcript_text && (
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer items-center rounded-md font-heading text-sm font-semibold text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus">
            Transcripción
          </summary>
          <p className="whitespace-pre-line font-sans text-sm leading-relaxed text-fg-muted">{block.transcript_text}</p>
        </details>
      )}
    </aside>
  );
}
