import { NavigationComplete } from "@/components/shell/navigation-metrics";
import { renderPage } from "@/components/ui/route-loading";
import { loadTeamsPage } from "@/features/teams/directory/loader";
import type { TeamsPageProps } from "@/features/teams/directory/logic";
import { TeamsBrowser } from "@/features/teams/directory/remember";
import { TeamsPageView } from "@/features/teams/directory/view";
import { TeamStatsTable } from "@/features/teams/team-stats-table";

export const dynamic = "force-dynamic";

export default async function TeamsPage(props: TeamsPageProps) {
  return renderPage(loadTeamsPage(props), data => {
    const { seasonId, seasons, sortedTeams, phase, directory } = data;
    return (
      <>
        {directory ? (
          <TeamsBrowser directory={directory} />
        ) : (
          <TeamsPageView seasonId={seasonId} seasons={seasons} phase={phase}>
            {seasonId && sortedTeams.length ? (
              <TeamStatsTable rows={sortedTeams} seasonId={seasonId} phase={phase} />
            ) : null}
          </TeamsPageView>
        )}
        <NavigationComplete />
      </>
    );
  });
}
