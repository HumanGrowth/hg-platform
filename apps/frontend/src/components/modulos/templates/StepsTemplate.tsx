import { InteractiveChecklist } from "@/components/modulos/blocks/InteractiveChecklist";
import { MarkdownBody } from "@/components/modulos/blocks/MarkdownBody";
import { PencilCircle } from "@/components/ui/brand";
import { detectChecklistItems, numberedListStart } from "@/lib/parsers/autoDetect";
import { cn } from "@/lib/utils";

import { useTemplateFrame } from "./frame-context";
import { GLASS_SURFACE, STACK, TemplateEyebrow, TemplateFooter, type TemplateProps } from "./parts";
import { EMPHASIS } from "./style";

interface Step {
  title: string;
  detail?: string | null;
}

/**
 * Steps (registro `aire`): pasos numerados (máx 5). Vienen de `checklist_items` o, si no hay, de la
 * lista `1. 2. 3.` del cuerpo (en ese caso el cuerpo se recorta a la intro para no
 * duplicar los pasos). Es una pieza visual estática — con tags no persiste
 * checks; sin tags usa `InteractiveChecklist` sobre vidrio, como el look clásico. Sin pasos cae a cuerpo editorial.
 */
export function StepsTemplate({ block, body, dimensionCode, p }: TemplateProps) {
  const { landscape } = useTemplateFrame();
  const explicit = block.checklist_items;
  const detected = explicit?.length ? null : detectChecklistItems(body);
  const steps: Step[] = explicit?.length ? explicit : (detected?.map((d) => ({ title: d.title })) ?? []);

  let intro = body;
  if (detected) {
    const start = numberedListStart(body);
    intro = start > 0 ? body.slice(0, start).trim() : "";
  }
  const shown = steps.slice(0, 5);
  // Sin tags, los pasos conservan los checks persistentes (y su propio «guardar»).
  const interactive = p.untagged && steps.length > 0;
  const size = EMPHASIS[p.emphasis];

  return (
    <div className={STACK}>
      <TemplateEyebrow label={block.eyebrow} />
      {intro && (
        <MarkdownBody variant={p.t.md} emphasis={p.emphasis} fluid className={size.body}>
          {intro}
        </MarkdownBody>
      )}
      {interactive && (
        <div className={cn(GLASS_SURFACE, "p-4")}>
          <InteractiveChecklist items={steps} storageKey={block.id} dimensionCode={dimensionCode} />
        </div>
      )}
      {!interactive && shown.length > 0 && (
        <ol className={landscape ? "grid grid-cols-2 gap-6" : "flex flex-col"}>
          {shown.map((step, i) => {
            const badge = (
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-primary font-display text-lg text-on-primary">
                {i + 1}
              </span>
            );
            return (
              <li
                key={`${i}-${step.title}`}
                className={cn("relative flex items-start gap-4", !landscape && "pb-6 last:pb-0")}
              >
                {!landscape && i < shown.length - 1 && (
                  <span aria-hidden className="step-line absolute bottom-0 left-[19px] top-10 w-0.5" />
                )}
                {p.motif === "pencil" ? (
                  <PencilCircle tone={p.accent.pencil} strokeWidth={3} className="shrink-0 !px-2 !py-2">
                    {badge}
                  </PencilCircle>
                ) : (
                  <span className="relative shrink-0">{badge}</span>
                )}
                <div className="flex flex-col gap-1 pt-1.5">
                  <span className="font-heading text-[length:clamp(1.05rem,4.4cqmin,1.5rem)] font-semibold leading-snug text-fg">
                    {step.title}
                  </span>
                  {step.detail && (
                    <span className="font-sans text-[length:clamp(0.875rem,3.5cqmin,1.1rem)] text-fg-muted">{step.detail}</span>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <TemplateFooter
        block={block}
        fullCitation={p.untagged}
        dimensionCode={dimensionCode}
        saveText={interactive ? undefined : shown.map((s) => `• ${s.title}`).join("\n")}
      />
    </div>
  );
}
