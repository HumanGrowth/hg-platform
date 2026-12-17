import type { GameConfig } from "@/lib/types";

import { AllocateGame } from "./AllocateGame";
import { BridgeGame } from "./BridgeGame";
import { PairsGame } from "./PairsGame";
import type { DynamicViewProps } from "./registry";
import { SortGame } from "./SortGame";

/** Mini juego: siempre opcional, sin rankings ni comparación con otras personas. */
export function GameView({ config, ...props }: DynamicViewProps<GameConfig>) {
  switch (config.mechanic) {
    case "sort":
      return <SortGame {...props} config={config} />;
    case "allocate":
      return <AllocateGame {...props} config={config} />;
    case "associate":
      return "pairs" in config ? (
        <PairsGame {...props} config={config} />
      ) : (
        <BridgeGame {...props} config={config} />
      );
  }
}
