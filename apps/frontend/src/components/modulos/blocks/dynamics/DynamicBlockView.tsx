"use client";

import * as React from "react";

import { UnitStage, useInStage } from "@/components/modulos/stage/UnitStage";
import { registerFor, stageFor } from "@/components/modulos/stage/registers";
import type { InteractiveBlock, InteractiveLast, InteractivePayload } from "@/lib/types";

import { BlockUnavailable } from "./BlockUnavailable";
import { DYNAMIC_VIEWS, SHOWS_PREVIOUS } from "./registry";

/**
 * Enruta una dinámica a su vista. Espera la respuesta anterior solo cuando la pantalla la
 * usa: al volver a un bloque completado o en los tipos que la muestran. Si no se puede
 * leer, se sigue sin ella.
 */
export function DynamicBlockView({
  block,
  dimensionCode,
  isCompleted,
  onCompleteBlock,
  onSubmit,
  onLoadLast,
  onAdvance,
}: {
  block: InteractiveBlock;
  dimensionCode?: string;
  isCompleted: boolean;
  onCompleteBlock: () => Promise<void>;
  onSubmit?: (answer: object) => Promise<InteractivePayload>;
  onLoadLast?: () => Promise<InteractiveLast | null>;
  onAdvance?: () => void;
}) {
  const inStage = useInStage();
  const View = DYNAMIC_VIEWS[block.block_type];
  const needsLast =
    onLoadLast !== undefined && block.block_type !== "respiro" && (isCompleted || SHOWS_PREVIOUS.has(block.block_type));
  // `undefined` = todavía cargando.
  const [last, setLast] = React.useState<InteractiveLast | null | undefined>(needsLast ? undefined : null);

  React.useEffect(() => {
    if (!needsLast || !onLoadLast) return;
    let active = true;
    onLoadLast()
      .then((r) => active && setLast(r))
      .catch(() => active && setLast(null));
    return () => {
      active = false;
    };
    // Una vez por bloque (se monta con `key`): responder no recarga la pantalla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!View || !block.config) {
    return <BlockUnavailable dimensionCode={dimensionCode} onCompleteBlock={onCompleteBlock} />;
  }
  const view =
    last === undefined ? (
      <div aria-busy="true" className="h-full w-full" />
    ) : (
      <View
        config={block.config}
        dimensionCode={dimensionCode}
        isCompleted={isCompleted}
        last={last}
        save={onSubmit ?? (async () => ({}))}
        complete={onCompleteBlock}
        onAdvance={onAdvance}
      />
    );
  if (inStage) return view;
  const stage = stageFor(registerFor(block));
  return (
    <UnitStage theme={stage.theme} boost={stage.boost} dimensionCode={dimensionCode} className="md:rounded-glass">
      {view}
    </UnitStage>
  );
}
