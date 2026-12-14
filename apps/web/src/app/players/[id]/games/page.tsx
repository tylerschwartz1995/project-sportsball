import { renderPage } from "@/components/ui/route-loading";
import { loadPlayerGamesPage } from '@/features/players/game-log/loader';
import type { PlayerGamesPageProps } from '@/features/players/game-log/logic';
import { PlayerGamesPageView } from '@/features/players/game-log/view';

export const dynamic = "force-dynamic";

export default async function PlayerGamesPage(props: PlayerGamesPageProps) {
  return renderPage(loadPlayerGamesPage(props), data => <PlayerGamesPageView {...data} />);
}
