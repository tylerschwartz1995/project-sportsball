import { renderPage } from "@/components/ui/route-loading";
import { loadGamesPage } from '@/features/games/directory/loader';
import type { GamesPageProps } from '@/features/games/directory/logic';
import { GamesPageView } from '@/features/games/directory/view';

export const dynamic = "force-dynamic";

export default async function GamesPage(props: GamesPageProps) {
  // Let a cache hit paint once, but start the shell and its assets early
  // when a fresh schedule is still being read on the first visit.
  return renderPage(loadGamesPage(props), data => <GamesPageView {...data} />, 24);
}
