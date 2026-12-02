import { MarkdownBody } from "@/components/modulos/blocks/MarkdownBody";

import { STACK, TemplateEyebrow, TemplateFooter, type TemplateProps } from "./parts";
import { EMPHASIS } from "./style";

/** Editorial (registro `aire`): eyebrow + titular opcional (`>>`) + cuerpo, sin tarjeta. */
export function EditorialTemplate({ block, body, p }: TemplateProps) {
  return (
    <div className={STACK}>
      <TemplateEyebrow label={block.eyebrow} />
      <MarkdownBody variant={p.t.md} emphasis={p.emphasis} fluid className={EMPHASIS[p.emphasis].body}>
        {body}
      </MarkdownBody>
      <TemplateFooter block={block} fullCitation={p.untagged} />
    </div>
  );
}
