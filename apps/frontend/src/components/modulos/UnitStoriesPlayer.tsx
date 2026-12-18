"use client";

import { motion } from "framer-motion";
import * as React from "react";

import { BlockRenderer } from "@/components/modulos/BlockRenderer";
import { isPillarMarkBlock } from "@/components/modulos/blocks/pillar-mark-context";
import { BlockTransition } from "@/components/modulos/BlockTransition";
import { PlayerFooter, PlayerHeader } from "@/components/modulos/PlayerChrome";
import { BlockActionProvider, type BlockAction } from "@/components/modulos/stage/block-action";
import { blockStage } from "@/components/modulos/stage/block-stage";
import { UnitStage } from "@/components/modulos/stage/UnitStage";
import { UnitCompletionCard } from "@/components/modulos/UnitCompletionCard";
import { Dialog } from "@/components/ui/dialog";
import {
  apiCompleteBlock,
  apiGetLastInteractive,
  apiSubmitInteractive,
  apiSubmitQuiz,
  apiSubmitReflection,
} from "@/lib/api";
import { useShouldAnimate } from "@/lib/motion/useShouldAnimate";
import type {
  BlockProgressOut,
  LearningUnitAttempt,
  LearningUnitDetail,
  QuizSubmitPayload,
} from "@/lib/types";
import { cn } from "@/lib/utils";

const CLOSE_SWIPE_THRESHOLD = 120;

export interface UnitStoriesPlayerProps {
  unit: LearningUnitDetail;
  attempt: LearningUnitAttempt;
  onClose: () => void;
}

/**
 * Player mobile fullscreen "stories" (TASK B-04) — botones «Volver» y
 * «Continuar» siempre visibles, toque lateral como acelerador, progreso segmentado, swipe-down para cerrar (con confirmación si
 * hay progreso).
 */
export function UnitStoriesPlayer({ unit, attempt, onClose }: UnitStoriesPlayerProps) {
  const shouldAnimate = useShouldAnimate();
  const [currentIndex, setCurrentIndex] = React.useState(0);
  const [blockProgress, setBlockProgress] = React.useState<BlockProgressOut[]>(attempt.block_progress);
  const [showCompletion, setShowCompletion] = React.useState(false);
  const [showExitConfirm, setShowExitConfirm] = React.useState(false);
  const [showHint, setShowHint] = React.useState(true);
  const [action, setAction] = React.useState<BlockAction | null>(null);

  const currentBlock = unit.blocks[currentIndex];
  const currentProgress = blockProgress.find((bp) => bp.unit_block_id === currentBlock.id);
  const isCurrentCompleted = currentProgress?.status === "completed";
  const canAdvance = !currentBlock.required || isCurrentCompleted;
  const isLastBlock = currentIndex === unit.blocks.length - 1;
  const hasProgress = currentIndex > 0 || blockProgress.length > 0;

  function upsertProgress(bp: BlockProgressOut) {
    setBlockProgress((prev) => [...prev.filter((p) => p.unit_block_id !== bp.unit_block_id), bp]);
  }

  function goNext() {
    setShowHint(false);
    if (!canAdvance) return;
    if (isLastBlock) {
      setShowCompletion(true);
      return;
    }
    setCurrentIndex((i) => i + 1);
  }

  function goPrev() {
    setShowHint(false);
    if (currentIndex === 0) return;
    setCurrentIndex((i) => i - 1);
  }

  function onEdgeTap(e: React.MouseEvent<HTMLDivElement>) {
    // El diálogo de «Guardar» va por portal pero burbujea por React: se ignora.
    const target = e.target as HTMLElement;
    if (!e.currentTarget.contains(target)) return;
    if (target.closest("button, a, input, textarea, select, label, summary, [role]")) return;
    const box = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - box.left) / box.width;
    if (x <= 0.15) goPrev();
    else if (x >= 0.85) goNext();
  }

  function requestClose() {
    if (hasProgress) {
      setShowExitConfirm(true);
    } else {
      onClose();
    }
  }

  // ─── Handlers pasados a BlockRenderer (bindeados al bloque actual) ───

  async function onCompleteBlock() {
    const bp = await apiCompleteBlock(unit.slug, currentBlock.id);
    upsertProgress(bp);
  }

  async function onSubmitQuiz(responses: QuizSubmitPayload[]) {
    const res = await apiSubmitQuiz(unit.slug, currentBlock.id, responses);
    upsertProgress({
      unit_block_id: currentBlock.id,
      status: res.block_completed ? "completed" : "started",
      submitted_at: new Date().toISOString(),
    });
    return res;
  }

  async function onSubmitInteractive(answer: object) {
    const res = await apiSubmitInteractive(unit.slug, currentBlock.id, answer);
    upsertProgress({
      unit_block_id: currentBlock.id,
      status: "completed",
      submitted_at: new Date().toISOString(),
    });
    return res.payload;
  }

  async function onSubmitReflection(text: string) {
    await apiSubmitReflection(unit.slug, currentBlock.id, text);
    upsertProgress({
      unit_block_id: currentBlock.id,
      status: "completed",
      submitted_at: new Date().toISOString(),
    });
  }

  const isVideoBlock =
    currentBlock.block_type === "video_intro" ||
    currentBlock.block_type === "video_teaching" ||
    currentBlock.block_type === "video_closing";

  /** A11y (TASK B-10): el player es fullscreen y sin esto quedaba inalcanzable
   * por teclado — Esc cierra, ←/→ navegan igual que los tap zones. */
  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;
      if (e.key === "Escape") requestClose();
      else if (e.key === "ArrowRight") goNext();
      else if (e.key === "ArrowLeft") goPrev();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIndex, canAdvance, isLastBlock, hasProgress]);

  if (showCompletion) {
    return (
      <div className="fixed inset-0 z-50">
        <UnitCompletionCard
          unit={unit}
          attempt={{ ...attempt, block_progress: blockProgress, completed_at: new Date().toISOString() }}
        />
      </div>
    );
  }

  const screen = (
    <div className="flex h-full flex-col pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)]">
      <PlayerHeader
        unit={unit}
        blockProgress={blockProgress}
        currentIndex={currentIndex}
        onJumpBack={setCurrentIndex}
        onClose={requestClose}
        className="px-4"
      />

      {/* Body. Los gestos son aceleradores de los botones de abajo: en video hay zonas
          IG-style de 30 % por lado (el centro es el play/pause); en el resto el toque
          en el 15 % lateral navega, salvo que caiga sobre algo interactivo. */}
      <div className="relative flex min-h-0 flex-1 items-center" onClick={isVideoBlock ? undefined : onEdgeTap}>
        {isVideoBlock && (
          <>
            <button
              type="button"
              tabIndex={-1}
              aria-hidden
              aria-label="Bloque anterior"
              onClick={goPrev}
              className="absolute inset-y-0 left-0 z-10 w-[30%] focus-visible:outline-none"
            />
            <button
              type="button"
              tabIndex={-1}
              aria-hidden
              aria-label="Siguiente bloque"
              onClick={goNext}
              className="absolute inset-y-0 right-0 z-10 w-[30%] focus-visible:outline-none"
            />
          </>
        )}
        <div
          // Video 9:16 se centra; text/quiz/reflection LLENAN el alto (TASK 3:
          // el BlockScreenLayout provee su propio gradient + padding + scroll).
          className={
            isVideoBlock
              ? "relative z-0 flex h-full w-full items-center justify-center"
              : "relative z-0 h-full w-full self-stretch overflow-hidden"
          }
        >
          <BlockTransition
            blockKey={currentBlock.id}
            tone={unit.narrative_tone}
            className="h-full w-full"
          >
            <BlockActionProvider value={setAction}>
            <BlockRenderer
              block={currentBlock}
              dimensionCode={unit.dimension_code}
              narrativeTone={unit.narrative_tone}
              showPillarMark={isPillarMarkBlock(unit.blocks, currentIndex)}
              isCompleted={isCurrentCompleted}
              onCompleteBlock={onCompleteBlock}
              onSubmitQuiz={onSubmitQuiz}
              onSubmitReflection={onSubmitReflection}
              onSubmitInteractive={onSubmitInteractive}
              onLoadInteractive={() => apiGetLastInteractive(unit.slug, currentBlock.id)}
              onAdvance={goNext}
            />
            </BlockActionProvider>
          </BlockTransition>
        </div>
      </div>

      {showHint && !isVideoBlock && (
        <p className="px-4 pb-1 text-center font-sans text-xs text-fg-muted">
          También podés tocar los costados para avanzar
        </p>
      )}
      <PlayerFooter
        action={action}
        canAdvance={canAdvance}
        isFirst={currentIndex === 0}
        onPrev={goPrev}
        onNext={goNext}
        className="px-4 pb-4 pt-2"
      />
    </div>
  );
  const stage = blockStage(unit, currentBlock);
  const content = stage ? (
    <UnitStage theme={stage.theme} boost={stage.boost} dimensionCode={unit.dimension_code}>
      {screen}
    </UnitStage>
  ) : (
    screen
  );

  return (
    <>
      {shouldAnimate ? (
        <motion.div
          className="glass-ambient fixed inset-x-0 top-0 z-50 h-dvh"
          drag="y"
          dragConstraints={{ top: 0, bottom: 0 }}
          dragElastic={{ top: 0, bottom: 0.5 }}
          onDragEnd={(_, info) => {
            if (info.offset.y > CLOSE_SWIPE_THRESHOLD) requestClose();
          }}
        >
          {content}
        </motion.div>
      ) : (
        <div className="glass-ambient fixed inset-x-0 top-0 z-50 h-dvh">{content}</div>
      )}

      <Dialog
        open={showExitConfirm}
        onClose={() => setShowExitConfirm(false)}
        title="¿Salir del módulo?"
        description="Tu progreso queda guardado — podés retomarlo cuando quieras."
      >
        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={() => setShowExitConfirm(false)}
            className="rounded-md px-4 py-2 font-sans text-sm font-semibold text-fg-muted hover:bg-bg-sunken"
          >
            Seguir acá
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded-md bg-primary px-4 py-2 font-sans text-sm font-semibold text-white hover:bg-primary-hover"
          >
            Salir
          </button>
        </div>
      </Dialog>
    </>
  );
}
