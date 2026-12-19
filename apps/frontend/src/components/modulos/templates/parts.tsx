import { CITATION_TIER_LABEL } from "@/components/modulos/blocks/citation-tier";
import { SaveTipButton } from "@/components/plan-accion/SaveTipButton";
import { MotifDots } from "@/components/ui/brand";
import { Eyebrow } from "@/components/ui/eyebrow";
import type { TextBlock } from "@/lib/types";

import type { ResolvedPresentation } from "./style";

/** Apilado vertical con espaciado fluido (escala con el marco, no con el viewport). */
export const STACK = "flex flex-col gap-[clamp(0.75rem,min(3.5cqmin,2.6cqh),1.5rem)]";

/** Props comunes de todas las plantillas de texto. */
export interface TemplateProps {
  block: TextBlock;
  /** `block.body` ya sin marcadores de citación `[n]`. */
  body: string;
  dimensionCode?: string;
  p: ResolvedPresentation;
}

export { GLASS_SURFACE } from "@/components/modulos/stage/surface";

/** Eyebrow del DS: los dos puntos de marca (verde + ámbar) + label. */
export function TemplateEyebrow({ label }: { label: string }) {
  if (!label) return null;
  return (
    <div className="flex items-center gap-2">
      <MotifDots size={9} gap={5} />
      <Eyebrow className="text-link">{label}</Eyebrow>
    </div>
  );
}

/**
 * Pie de la pantalla: filete, fuente a la izquierda y «Guardar en mi cuaderno» a la
 * derecha. `source` explícito gana sobre `citation`; sin fuente ni texto para guardar
 * no dibuja nada.
 */
export function TemplateFooter({
  block,
  source,
  dimensionCode,
  saveText,
  saveSource = "solution",
  fullCitation = false,
}: {
  block: TextBlock;
  source?: string | null;
  dimensionCode?: string;
  saveText?: string;
  saveSource?: "solution" | "custom";
  /** Suma el nivel de evidencia y el texto de la cita (bloques sin tags). */
  fullCitation?: boolean;
}) {
  const label = source ?? block.citation?.source;
  const url = block.citation?.doi_or_url;
  // Con `source` propio (la fuente del dato) el link es de la cita: solo se muestra con la cita completa.
  const isValidUrl = !!url && /^https?:\/\//.test(url) && (!source || fullCitation);
  const canSave = !!saveText?.trim();
  if (!label && !canSave) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border pt-3">
      {label ? (
        <p className="min-w-0 font-sans text-xs text-fg-muted">
          {fullCitation && block.citation && (
            <span className="mb-1 block">
              {CITATION_TIER_LABEL[block.citation.tier] ?? block.citation.tier}: {block.citation.text}
            </span>
          )}
          Fuente: {label}
          {isValidUrl && (
            <>
              {" · "}
              <a href={url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
                Ver fuente
              </a>
            </>
          )}
        </p>
      ) : (
        <span />
      )}
      {canSave && (
        <SaveTipButton
          prefillText={saveText}
          dimensionCode={dimensionCode}
          blockId={block.id}
          source={saveSource}
          tone="text"
          className="ml-auto"
        />
      )}
    </div>
  );
}
