import { unitsV3Look } from "@/lib/flags";
import type {
  Block,
  InteractiveLast,
  InteractivePayload,
  NarrativeTone,
  QuizSubmitPayload,
  QuizSubmitResponse,
} from "@/lib/types";

import { BlockUnavailable } from "./blocks/dynamics/BlockUnavailable";
import { DynamicBlockView } from "./blocks/dynamics/DynamicBlockView";
import { QuizBlockView } from "./blocks/QuizBlockView";
import { ReflectionBlockView } from "./blocks/ReflectionBlockView";
import { TextBlockView } from "./blocks/TextBlockView";
import { VideoBlockView } from "./blocks/VideoBlockView";
import { PillarMarkContext } from "./blocks/pillar-mark-context";
import { hasPresentation } from "./templates/registry";
import { TemplatedTextBlock } from "./templates/TemplatedTextBlock";

export interface BlockRendererHandlers {
  isCompleted: boolean;
  onCompleteBlock: () => Promise<void>;
  onSubmitQuiz: (responses: QuizSubmitPayload[]) => Promise<QuizSubmitResponse>;
  onSubmitReflection: (text: string) => Promise<void>;
  /** Guarda la respuesta de una dinámica. Sin este handler (preview) no se guarda nada. */
  onSubmitInteractive?: (answer: object) => Promise<InteractivePayload>;
  /** Última respuesta propia a la dinámica. */
  onLoadInteractive?: () => Promise<InteractiveLast | null>;
}

export interface BlockRendererProps extends BlockRendererHandlers {
  block: Block;
  /** Pilar de la unit — para la identidad visual por dimensión de los templates
   * (Sprint UI). Opcional: default primary si no se pasa. */
  dimensionCode?: string;
  /** `narrative_tone` de la unit — modula la escala/peso de las plantillas
   * sociales (con `presentation.emphasis_level` explícito, éste gana). */
  narrativeTone?: NarrativeTone | null;
  /** Metáfora grande del pilar como header de la pantalla (default true). Los
   * players la muestran sólo en el primer bloque de la unit. */
  showPillarMark?: boolean;
  /** Navegación del player (avanzar/cerrar) — la usa el botón "Finalizar" del
   * bloque de reflexión. Opcional (p.ej. el preview no navega). */
  onAdvance?: () => void;
}

/**
 * Router polimórfico por block_type (TASK B-06). Las dinámicas (ADR-0019) van todas
 * por `DynamicBlockView`; un tipo que este build no conoce muestra un aviso discreto.
 *
 * Los bloques de texto CON `presentation` (tags de plantilla social) delegan el
 * layout a `templateFor(block)` vía `TemplatedTextBlock`; los que no la traen —
 * todas las units ya creadas — siguen en `TextBlockView`, sin cambios, salvo con
 * el flag `unitsV3Look` encendido (UR-03).
 */
export function BlockRenderer({
  showPillarMark = true,
  ...props
}: BlockRendererProps) {
  return (
    <PillarMarkContext.Provider value={showPillarMark}>
      <BlockRendererInner {...props} />
    </PillarMarkContext.Provider>
  );
}

function BlockRendererInner({
  block,
  dimensionCode,
  narrativeTone,
  onAdvance,
  ...handlers
}: Omit<BlockRendererProps, "showPillarMark">) {
  switch (block.block_type) {
    case "video_intro":
    case "video_teaching":
    case "video_closing":
      return (
        <VideoBlockView
          block={block}
          dimensionCode={dimensionCode}
          isCompleted={handlers.isCompleted}
          onCompleteBlock={handlers.onCompleteBlock}
        />
      );
    case "text_context":
    case "text_evidence":
    case "text_solution":
    case "text_reflection":
      if (hasPresentation(block) || unitsV3Look()) {
        return (
          <TemplatedTextBlock
            block={block}
            dimensionCode={dimensionCode}
            narrativeTone={narrativeTone}
            isCompleted={handlers.isCompleted}
            onCompleteBlock={handlers.onCompleteBlock}
          />
        );
      }
      return (
        <TextBlockView
          block={block}
          dimensionCode={dimensionCode}
          isCompleted={handlers.isCompleted}
          onCompleteBlock={handlers.onCompleteBlock}
        />
      );
    case "quiz_recall":
      return (
        <QuizBlockView
          block={block}
          dimensionCode={dimensionCode}
          isCompleted={handlers.isCompleted}
          onSubmitQuiz={handlers.onSubmitQuiz}
        />
      );
    case "reflection_write":
      return (
        <ReflectionBlockView
          block={block}
          dimensionCode={dimensionCode}
          isCompleted={handlers.isCompleted}
          onSubmitReflection={handlers.onSubmitReflection}
          onAdvance={onAdvance}
        />
      );
    default:
      if ("config" in block) {
        return (
          <DynamicBlockView
            key={block.id}
            block={block}
            dimensionCode={dimensionCode}
            isCompleted={handlers.isCompleted}
            onCompleteBlock={handlers.onCompleteBlock}
            onSubmit={handlers.onSubmitInteractive}
            onLoadLast={handlers.onLoadInteractive}
            onAdvance={onAdvance}
          />
        );
      }
      return <BlockUnavailable dimensionCode={dimensionCode} onCompleteBlock={handlers.onCompleteBlock} />;
  }
}
