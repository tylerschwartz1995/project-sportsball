import { renderPage } from "@/components/ui/route-loading";
import { loadPlayersPage } from '@/features/players/directory/loader';
import type { PlayersPageProps } from '@/features/players/directory/logic';
import { PlayersPageView } from '@/features/players/directory/view';

export const dynamic = "force-dynamic";

export default async function PlayersPage(props: PlayersPageProps) {
  return renderPage(loadPlayersPage(props), data => <PlayersPageView {...data} />);
}
