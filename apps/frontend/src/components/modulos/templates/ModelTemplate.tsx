import { MarkdownBody } from "@/components/modulos/blocks/MarkdownBody";
import { Eyebrow } from "@/components/ui/eyebrow";
import { cn } from "@/lib/utils";

import { modelLines, splitHeadline } from "./headline";
import { STACK, TemplateEyebrow, TemplateFooter, type TemplateProps } from "./parts";
import { EMPHASIS } from "./style";

/**
 * Model (registro `aire`): un ejemplo de cómo suena. Titular `>>`, quién habla, el texto
 * en oraciones numeradas con la marca `marks[i]` debajo de la oración i, y el resto del
 * cuerpo (la respuesta, el cierre). Marcas de más que oraciones no se muestran.
 */
export function ModelTemplate({ block, body, dimensionCode, p }: TemplateProps) {
  const tags = block.presentation ?? {};
  const lines = modelLines(tags.text ?? "");
  const marks = tags.marks ?? [];
  const { headline, rest } = splitHeadline(body);
  const size = EMPHASIS[p.emphasis];

  return (
    <div className={STACK}>
      <TemplateEyebrow label={block.eyebrow} />
      {headline && (
        <MarkdownBody variant={p.t.md} emphasis={p.emphasis} fluid className={size.body}>
          {headline}
        </MarkdownBody>
      )}
      {tags.speaker && <Eyebrow className="text-fg-muted">{tags.speaker}</Eyebrow>}
      <ol className="flex flex-col gap-3.5">
        {lines.map((line, i) => (
          <li key={`${i}-${line}`} className="flex gap-3">
            <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary font-display text-[15px] text-on-primary">
              {i + 1}
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <p className="font-heading text-[length:clamp(1rem,min(4.2cqmin,3.2cqh),1.35rem)] font-semibold leading-[1.4] text-fg">
                {line}
              </p>
              {marks[i] && <Eyebrow className="text-[11px] text-link">{marks[i]}</Eyebrow>}
            </div>
          </li>
        ))}
      </ol>
      {rest && (
        <MarkdownBody variant={p.t.md} emphasis={p.emphasis} fluid className={cn(size.body, "[&_p]:text-fg-muted")}>
          {rest}
        </MarkdownBody>
      )}
      <TemplateFooter block={block} fullCitation={p.untagged} dimensionCode={dimensionCode} saveText={lines.join("\n")} />
    </div>
  );
}
