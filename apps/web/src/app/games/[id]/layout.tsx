import type { ReactNode } from "react";
import { GamePanelHistory } from "@/features/games/detail/game-panels";

// Shared only between views of this game. Changing game IDs starts empty.
export default function GameLayout({ children }: { children: ReactNode }) {
  return <GamePanelHistory>{children}</GamePanelHistory>;
}
