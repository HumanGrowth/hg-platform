"use client";

import { Check, Maximize2, Minimize2 } from "lucide-react";
import * as React from "react";

import { BlockRenderer } from "@/components/modulos/BlockRenderer";
import { isPillarMarkBlock } from "@/components/modulos/blocks/pillar-mark-context";
import { BlockTransition } from "@/components/modulos/BlockTransition";
import { CHIP, PlayerFooter, PlayerHeader } from "@/components/modulos/PlayerChrome";
import { BlockActionProvider, type BlockAction } from "@/components/modulos/stage/block-action";
import { blockLabel } from "@/components/modulos/stage/block-labels";
import { VideoBridgeContext, type VideoBridge } from "@/components/modulos/stage/video-bridge";
import { VideoContextPanel } from "@/components/modulos/VideoContextPanel";
import { blockStage } from "@/components/modulos/stage/block-stage";
import { UnitStage } from "@/components/modulos/stage/UnitStage";
import { UnitCompletionCard } from "@/components/modulos/UnitCompletionCard";
import { AISoonBadge } from "@/components/shared/AISoonBadge";
import {
  apiCompleteBlock,
  apiGetLastInteractive,
  apiSubmitInteractive,
  apiSubmitQuiz,
  apiSubmitReflection,
} from "@/lib/api";
import type {
  BlockProgressOut,
  LearningUnitAttempt,
  LearningUnitDetail,
  QuizSubmitPayload,
} from "@/lib/types";
import { cn } from "@/lib/utils";

export interface UnitBackToBackPlayerProps {
  unit: LearningUnitDetail;
  attempt: LearningUnitAttempt;
  onClose: () => void;
}

/** Player desktop 2 columnas + índice + focus mode (TASK B-05). */
export function UnitBackToBackPlayer({ unit, attempt, onClose }: UnitBackToBackPlayerProps) {
  const [currentIndex, setCurrentIndex] = React.useState(0);
  const [blockProgress, setBlockProgress] = React.useState<BlockProgressOut[]>(attempt.block_progress);
  const [focusMode, setFocusMode] = React.useState(false);
  const [showCompletion, setShowCompletion] = React.useState(false);
  const [action, setAction] = React.useState<BlockAction | null>(null);
  // Columna de contexto del video: tiempo actual y salto a capítulos.
  const [videoTime, setVideoTime] = React.useState(0);
  const seekRef = React.useRef<((seconds: number) => void) | null>(null);
  const [canSeek, setCanSeek] = React.useState(false);
  const bridge = React.useMemo<VideoBridge>(
    () => ({
      onTime: (t) => setVideoTime(Math.floor(t)),
      registerSeek: (seek) => {
        seekRef.current = seek;
        setCanSeek(seek !== null);
      },
    }),
    [],
  );

  const currentBlock = unit.blocks[currentIndex];
  const isVideoBlock = currentBlock.block_type.startsWith("video_");
  const currentProgress = blockProgress.find((bp) => bp.unit_block_id === currentBlock.id);
  const isCurrentCompleted = currentProgress?.status === "completed";
  const canAdvance = !currentBlock.required || isCurrentCompleted;
  const isLastBlock = currentIndex === unit.blocks.length - 1;

  /** Bloques alcanzables por click en el índice: completed + el siguiente
   * inmediato — mismo gating lineal que el player mobile. */
  const maxReachableIndex = React.useMemo(() => {
    for (let i = 0; i < unit.blocks.length; i++) {
      const b = unit.blocks[i];
      const completed = blockProgress.some((bp) => bp.unit_block_id === b.id && bp.status === "completed");
      if (b.required && !completed) return i;
    }
    return unit.blocks.length - 1;
  }, [unit.blocks, blockProgress]);

  function upsertProgress(bp: BlockProgressOut) {
    setBlockProgress((prev) => [...prev.filter((p) => p.unit_block_id !== bp.unit_block_id), bp]);
  }

  React.useEffect(() => setVideoTime(0), [currentIndex]);

  function goNext() {
    if (!canAdvance) return;
    if (isLastBlock) {
      setShowCompletion(true);
      return;
    }
    setCurrentIndex((i) => i + 1);
  }

  function goPrev() {
    if (currentIndex === 0) return;
    setCurrentIndex((i) => i - 1);
  }

  function jumpTo(index: number) {
    if (index > maxReachableIndex) return;
    setCurrentIndex(index);
  }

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

  /** ←/→ navega, F togglea focus mode. "Espacio toggle play video" del spec
   * queda sin implementar — el iframe de YouTube (MVP sin JSAPI, ver B-06)
   * no expone un control de play/pause programático. */
  React.useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA") return;
      if (e.key === "ArrowRight") goNext();
      else if (e.key === "ArrowLeft") goPrev();
      else if (e.key.toLowerCase() === "f") setFocusMode((v) => !v);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentIndex, canAdvance, isLastBlock]);

  if (showCompletion) {
    return (
      <div className="mx-auto h-full w-full max-w-2xl overflow-hidden rounded-glass">
        <UnitCompletionCard
          unit={unit}
          attempt={{ ...attempt, block_progress: blockProgress, completed_at: new Date().toISOString() }}
        />
      </div>
    );
  }

  const stage = blockStage(unit, currentBlock);
  const blockEl = (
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
  );

  return (
    <div className={cn(focusMode ? "glass-ambient fixed inset-0 z-50 flex flex-col gap-4 p-8" : "flex h-full flex-col gap-4")}>
      {!focusMode && (
        <PlayerHeader
          unit={unit}
          blockProgress={blockProgress}
          currentIndex={currentIndex}
          onJumpBack={setCurrentIndex}
          onClose={onClose}
        />
      )}

      <div
        className={cn(
          // Una fila con alto definido: el video se mide contra ella y nunca pisa los botones.
          "grid min-h-0 flex-1 grid-rows-[minmax(0,1fr)] gap-6",
          focusMode
            ? "grid-cols-1 place-items-center"
            : isVideoBlock
              ? // Laterales iguales: el video queda en el centro real de la pantalla.
                "grid-cols-[minmax(0,1fr)_280px] lg:grid-cols-[240px_minmax(0,1fr)_240px] xl:grid-cols-[260px_minmax(0,1fr)_260px]"
              : "grid-cols-[1fr_280px]",
        )}
      >
        {"video_url" in currentBlock && !focusMode && (
          <VideoContextPanel
            unit={unit}
            block={currentBlock}
            index={currentIndex}
            currentTime={videoTime}
            onSeek={canSeek ? (sec) => seekRef.current?.(sec) : null}
            className="hidden max-h-full self-start lg:flex"
          />
        )}
        <div
          className={cn(
            "min-h-0 min-w-0",
            isVideoBlock
              ? // 9:16 a la altura disponible; el ancho sale de la proporción.
                "aspect-[9/16] h-full max-w-full justify-self-center overflow-hidden rounded-glass bg-black"
              : // El BlockScreenLayout (h-full + overflow-y-auto) scrollea el texto largo adentro.
                "h-full overflow-hidden rounded-glass",
            !isVideoBlock && focusMode && "w-full max-w-2xl",
          )}
        >
          <VideoBridgeContext.Provider value={isVideoBlock ? bridge : null}>
            {stage && !isVideoBlock ? (
              <UnitStage theme={stage.theme} boost={stage.boost} dimensionCode={unit.dimension_code}>
                {blockEl}
              </UnitStage>
            ) : (
              blockEl
            )}
          </VideoBridgeContext.Provider>
        </div>

        {!focusMode && (
          <nav
            aria-label="Índice de bloques"
            className="glass-surface-strong flex max-h-full min-h-0 flex-col gap-1 self-start overflow-y-auto p-2"
          >
            {unit.blocks.map((b, i) => {
              const completed = blockProgress.some((bp) => bp.unit_block_id === b.id && bp.status === "completed");
              const reachable = i <= maxReachableIndex;
              const active = i === currentIndex;
              return (
                <button
                  key={b.id}
                  type="button"
                  disabled={!reachable}
                  onClick={() => jumpTo(i)}
                  aria-current={active ? "step" : undefined}
                  className={cn(
                    "flex items-center gap-2 rounded-md border px-3 py-2 text-left font-sans text-sm transition-colors",
                    "disabled:cursor-not-allowed disabled:opacity-40",
                    // Fila activa: glass-inset + text-fg (text-primary no llega a 4.5:1 en dark; ver glass-contrast.test).
                    active ? "glass-inset font-semibold text-fg" : "glass-hover-bg border-transparent text-fg-muted",
                  )}
                >
                  {completed ? (
                    <Check size={16} strokeWidth={2} className="shrink-0 text-success" />
                  ) : (
                    <span
                      className={cn(
                        "h-2 w-2 shrink-0 rounded-full",
                        active ? "bg-primary" : "bg-border-strong",
                      )}
                    />
                  )}
                  {blockLabel(b)}
                </button>
              );
            })}
            <AISoonBadge
              variant="pill"
              label="Chatear con esta dimensión"
              dimensionCode={unit.dimension_code}
              className="mt-2 self-start"
            />
          </nav>
        )}
      </div>

      <PlayerFooter
        action={action}
        canAdvance={canAdvance}
        isFirst={currentIndex === 0}
        onPrev={goPrev}
        onNext={goNext}
        className="mx-auto w-full max-w-2xl"
      >
        <button
          type="button"
          onClick={() => setFocusMode((v) => !v)}
          aria-label={focusMode ? "Salir de modo foco" : "Modo foco"}
          className={CHIP}
        >
          {focusMode ? <Minimize2 size={18} strokeWidth={1.8} /> : <Maximize2 size={18} strokeWidth={1.8} />}
        </button>
        {focusMode && (
          <button
            type="button"
            onClick={onClose}
            className="glass-fill glass-edge h-11 rounded-full border px-4 font-sans text-sm font-semibold text-fg"
          >
            Cerrar
          </button>
        )}
      </PlayerFooter>
    </div>
  );
}
