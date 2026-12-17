import type * as React from "react";

import type { DynamicBlockType, InteractiveLast, InteractivePayload } from "@/lib/types";

import { CommitmentView } from "./CommitmentView";
import { DialogueView } from "./DialogueView";
import { GameView } from "./GameView";
import { PerspectiveView } from "./PerspectiveView";
import { PredictRevealView } from "./PredictRevealView";
import { ReframeView } from "./ReframeView";
import { RespiroView } from "./RespiroView";
import { ScenarioView } from "./ScenarioView";
import { SortCardsView } from "./SortCardsView";
import { SpectrumView } from "./SpectrumView";
import { TeachBackView } from "./TeachBackView";

/** Lo que recibe la vista de cada dinámica. */
export interface DynamicViewProps<C> {
  config: C;
  dimensionCode?: string;
  isCompleted: boolean;
  /** Última respuesta propia. Su forma puede ser de una versión vieja del contenido:
   * validarla antes de usarla como índice. */
  last: InteractiveLast | null;
  /** Guarda la respuesta, completa el bloque y devuelve lo que quedó guardado. */
  save: (answer: object) => Promise<InteractivePayload>;
  /** Completa un bloque que no guarda respuestas. */
  complete: () => Promise<void>;
  onAdvance?: () => void;
}

// La vista y la `config` se emparejan por clave, y la `config` ya la validó el backend.
type AnyView = React.ComponentType<DynamicViewProps<any>>;

/** Una vista por tipo implementado. */
export const DYNAMIC_VIEWS: Record<DynamicBlockType, AnyView> = {
  commitment: CommitmentView,
  dialogue: DialogueView,
  game: GameView,
  perspective: PerspectiveView,
  predict_reveal: PredictRevealView,
  reframe: ReframeView,
  respiro: RespiroView,
  scenario: ScenarioView,
  sort_cards: SortCardsView,
  spectrum: SpectrumView,
  teach_back: TeachBackView,
};

/** Tipos que muestran la respuesta anterior antes de contestar de nuevo. */
export const SHOWS_PREVIOUS: ReadonlySet<DynamicBlockType> = new Set(["spectrum", "game"]);
