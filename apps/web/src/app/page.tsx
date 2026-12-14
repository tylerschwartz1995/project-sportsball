import GamesPage from "./games/page";
import { GamesAddress } from "./games-address";
import type { GamesPageProps } from "@/features/games/directory/logic";

export const dynamic = "force-dynamic";

// Serve the slate in the already authorized document. Keep the old home
// link's parameter allowlist and canonical URL without another HTTP request.
export default async function Home({ searchParams }: GamesPageProps) {
  const { season, date } = await searchParams;
  const query = new URLSearchParams();
  if (typeof season === "string") query.set("season", season);
  if (typeof date === "string") query.set("date", date);
  return (
    <>
      <GamesAddress query={query.toString()} />
      <GamesPage searchParams={Promise.resolve(Object.fromEntries(query))} />
    </>
  );
}
