import { MarkdownBody } from "@/components/modulos/blocks/MarkdownBody";
import { QuoteMark } from "@/components/ui/brand";
import { AccentText } from "@/components/modulos/stage/AccentText";
import { cn } from "@/lib/utils";

import { STACK, TemplateEyebrow, TemplateFooter, type TemplateProps } from "./parts";
import { EMPHASIS } from "./style";

/** Separa las líneas `> cita` (no `>>`) del resto del cuerpo. */
function splitQuoteLines(body: string): { quote: string | null; rest: string } {
  const quoteLines: string[] = [];
  const restLines: string[] = [];
  for (const line of body.split("\n")) {
    if (/^\s*>(?!>)/.test(line)) quoteLines.push(line.replace(/^\s*>\s?/, "").trim());
    else restLines.push(line);
  }
  return {
    quote: quoteLines.length ? quoteLines.join(" ").trim() : null,
    rest: restLines.join("\n").replace(/\n{3,}/g, "\n\n").trim(),
  };
}

/**
 * Quote (registro `pausa`, oscuro): comillas ámbar, la frase en Poppins con una palabra
 * en ámbar y la atribución con un filete dorado. La frase sale de `pull_quote` → líneas
 * `> cita` del cuerpo → el cuerpo entero (sin frase clara cae a cuerpo editorial).
 */
export function QuoteTemplate({ block, body, p }: TemplateProps) {
  const pull = block.presentation?.pull_quote;
  const fromBody = pull ? null : splitQuoteLines(body);
  const quoteText = pull?.text ?? fromBody?.quote ?? null;
  const rest = pull ? body : (fromBody?.quote ? fromBody.rest : "");
  const size = EMPHASIS[p.emphasis];

  return (
    <div className={STACK}>
      <TemplateEyebrow label={block.eyebrow} />
      {p.motif === "quote" && <QuoteMark size={64} tone={p.accent.quote} />}
      {quoteText ? (
        <p className="font-heading text-[length:clamp(1.35rem,min(7.2cqmin,5.4cqh),2.5rem)] font-semibold leading-[1.25] text-fg">
          <AccentText accentClassName="text-hg-amber">{quoteText.replace(/\s*\n+\s*/g, " ")}</AccentText>
        </p>
      ) : (
        <MarkdownBody variant={p.t.md} emphasis={p.emphasis} fluid className={size.body}>
          {body}
        </MarkdownBody>
      )}
      {pull?.attribution && (
        <div className="flex items-center gap-3">
          <span aria-hidden className="h-0.5 w-7 shrink-0 bg-hg-gold" />
          <p className="font-heading text-sm font-semibold text-fg">{pull.attribution}</p>
        </div>
      )}
      {rest && (
        <MarkdownBody variant={p.t.md} emphasis={p.emphasis} fluid className={cn(size.body, "[&_p]:text-fg-muted")}>
          {rest}
        </MarkdownBody>
      )}
      <TemplateFooter block={block} fullCitation={p.untagged} />
    </div>
  );
}
