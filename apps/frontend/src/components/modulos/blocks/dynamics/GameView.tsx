import type { GameConfig } from "@/lib/types";

import type { DynamicViewProps } from "./registry";
import { SortGame } from "./SortGame";

/** Mini juego: siempre opcional, sin rankings ni comparación con otras personas. */
export function GameView(props: DynamicViewProps<GameConfig>) {
  return <SortGame {...props} config={props.config} />;
}
