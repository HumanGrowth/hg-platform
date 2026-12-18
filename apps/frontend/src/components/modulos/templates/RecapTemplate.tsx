import { MarkdownBody } from "@/components/modulos/blocks/MarkdownBody";
import { cn } from "@/lib/utils";

import { STACK, TemplateEyebrow, TemplateFooter, type TemplateProps } from "./parts";
import { EMPHASIS } from "./style";

/** Tamaño de las palabras según la más larga, para que cada una entre en una línea. */
function recapSizeClass(longest: number): string {
  if (longest <= 8) return "text-[length:clamp(2.75rem,min(18.5cqmin,11cqh),6rem)]";
  if (longest <= 14) return "text-[length:clamp(2.1rem,min(11.5cqmin,8cqh),4.25rem)]";
  return "text-[length:clamp(1.6rem,min(7.6cqmin,6cqh),3rem)]";
}

/**
 * Recap (registro `dato`; con `tone: charcoal`, `pausa`): 2 a 4 palabras para recordar,
 * numeradas y en display. La de `emphasis` va en el acento del tema (naranja 700 en claro,
 * ámbar en oscuro); debajo, un filete dorado y el cuerpo.
 */
export function RecapTemplate({ block, body, dimensionCode, p }: TemplateProps) {
  const tags = block.presentation ?? {};
  const items = (tags.items ?? []).map((s) => s.trim()).filter(Boolean).slice(0, 4);
  // En claro, naranja 700: el de marca no llega a 3:1 sobre el escenario (stage-contrast.test).
  const accent = p.t.dark ? "text-hg-amber" : "text-hg-orange-700";
  const size = recapSizeClass(Math.max(...items.map((s) => s.length)));

  return (
    <div className={STACK}>
      <TemplateEyebrow label={block.eyebrow} />
      <ol className="flex flex-col gap-1.5">
        {items.map((item, i) => (
          <li key={`${i}-${item}`} className="flex items-baseline gap-3.5">
            <span className="w-[18px] shrink-0 font-heading text-xs font-semibold text-fg-muted">{i + 1}</span>
            <span
              className={cn(
                "min-w-0 break-words font-display uppercase leading-[1.02] tracking-tight",
                size,
                i === tags.emphasis ? accent : "text-fg",
              )}
            >
              {item}
            </span>
          </li>
        ))}
      </ol>
      <span aria-hidden className="h-0.5 w-7 bg-hg-gold" />
      {body && (
        <MarkdownBody variant={p.t.md} emphasis={p.emphasis} fluid className={cn(EMPHASIS[p.emphasis].body, "[&_p]:text-fg-muted")}>
          {body}
        </MarkdownBody>
      )}
      <TemplateFooter
        block={block}
        fullCitation={p.untagged}
        dimensionCode={dimensionCode}
        saveText={[items.join(" · "), body].filter(Boolean).join("\n")}
      />
    </div>
  );
}
