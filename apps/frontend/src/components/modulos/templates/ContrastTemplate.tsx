import { MarkdownBody } from "@/components/modulos/blocks/MarkdownBody";
import { Eyebrow } from "@/components/ui/eyebrow";
import { cn } from "@/lib/utils";

import { splitHeadline } from "./headline";
import { GLASS_SURFACE, STACK, TemplateEyebrow, TemplateFooter, type TemplateProps } from "./parts";
import { EMPHASIS } from "./style";

const SIDE_TEXT = "hyphens-auto break-words font-sans text-[length:clamp(0.95rem,min(3.9cqmin,3cqh),1.25rem)] leading-[1.45]";

/**
 * Contrast (registro `aire`): titular `>>`, dos lados enfrentados con un «≠» entre ellos
 * y el resto del cuerpo como conclusión. El lado izquierdo va sobre vidrio; el derecho,
 * con borde punteado y texto atenuado: es la lectura que se deja atrás.
 */
export function ContrastTemplate({ block, body, dimensionCode, p }: TemplateProps) {
  const tags = block.presentation ?? {};
  const { headline, rest } = splitHeadline(body);
  const size = EMPHASIS[p.emphasis];
  const neq = p.t.dark ? "text-hg-amber" : "text-dimension-ink-p6";

  return (
    <div className={STACK}>
      <TemplateEyebrow label={block.eyebrow} />
      {headline && (
        <MarkdownBody variant={p.t.md} emphasis={p.emphasis} fluid className={size.body}>
          {headline}
        </MarkdownBody>
      )}
      <div className="relative grid grid-cols-2 gap-7">
        <div className={cn(GLASS_SURFACE, "min-w-0 flex flex-col gap-2 p-[clamp(0.75rem,3.5cqmin,1.25rem)]")}>
          {tags.left_label && <Eyebrow className="text-link">{tags.left_label}</Eyebrow>}
          <p className={cn(SIDE_TEXT, "text-fg")}>{tags.left}</p>
        </div>
        <div className="flex min-w-0 flex-col gap-2 rounded-glass border border-dashed border-border-strong p-[clamp(0.75rem,3.5cqmin,1.25rem)]">
          {tags.right_label && <Eyebrow className="text-fg-muted">{tags.right_label}</Eyebrow>}
          <p className={cn(SIDE_TEXT, "text-fg-muted")}>{tags.right}</p>
        </div>
        <span
          aria-hidden
          className={cn(
            "absolute left-1/2 top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-surface-page font-heading text-base font-semibold",
            neq,
          )}
        >
          ≠
        </span>
      </div>
      {rest && (
        <MarkdownBody variant={p.t.md} emphasis={p.emphasis} fluid className={cn(size.body, "[&_p]:text-fg-muted")}>
          {rest}
        </MarkdownBody>
      )}
      <TemplateFooter block={block} fullCitation={p.untagged} dimensionCode={dimensionCode} saveText={rest} />
    </div>
  );
}
