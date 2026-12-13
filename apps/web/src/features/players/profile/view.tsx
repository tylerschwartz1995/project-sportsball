import { formatSeasonLabel } from "@/contracts/season";
import { ReturnLink } from "@/components/ui/exploration-link";
import { NavigationComplete } from "@/components/shell/navigation-metrics";
import { SiteHeader } from "@/components/shell/site-header";
import { SeasonPhaseFilter } from "@/features/league/season-phase-filter";
import { PlayerCareer, SeasonTeams, type ProfileSeason } from "@/features/players/player-career";
import { TeamLogoStack } from "@/features/teams/team-logo";
import { formatPlayerPosition, formatPlayerPositionLong } from "@/lib/player-position";
import type { loadPlayerPage } from './loader';
import { formatBirthDetails, formatDraft, formatHandedness, formatHeight } from './logic';

function SeasonLine({ row, phase }: { row: ProfileSeason; phase: string }) {
  const season = formatSeasonLabel(Math.floor(row.seasonId / 10000), row.seasonId % 10000);
  const sv = row.savePercentage ?? (row.saves != null && row.shotsAgainst ? row.saves / row.shotsAgainst : null);
  const stats = row.kind === "goalie"
    ? [[row.wins, "W"], [sv?.toFixed(3).replace(/^0/, ""), "SV%"], [row.goalsAgainstAverage?.toFixed(2), "GAA"],
       [row.goalsSavedPer60?.toFixed(2), "GSAx/60"]]
    : [[row.goals, "G"], [row.assists, "A"], [row.points, "PTS"], [row.advancedIndividualXGoals?.toFixed(2), "5-on-5 ixG"]];
  return <div className="player-season-line">
    <strong>{season} · {phase === "playoffs" ? "Playoffs" : "Regular season"}</strong>
    <span><b>{row.games}</b> GP</span>
    {stats.map(([value, label]) => value != null && <span key={label}><b>{value}</b> {label}</span>)}
  </div>;
}

export function PlayerPageView({ phase, season, selected, profile, career }: Awaited<ReturnType<typeof loadPlayerPage>>) {
  const teams = selected?.clubs ?? [];
  return <main className="player-profile mx-auto min-h-screen w-full max-w-7xl px-4 py-6 sm:px-8 lg:px-10">
    <SiteHeader active="players" />
    <section className="py-8">
      <ReturnLink fallback={`/players?phase=${phase}${season ? `&season=${season}` : ""}`} />
      <header className="modern-player-identity profile-heading" data-team-code={teams.length === 1 ? teams[0].abbreviation : undefined}>
        <div className="profile-name">
          {teams.length > 0 && <TeamLogoStack teams={teams} size={teams.length > 1 ? "compact" : "profile"} prominent />}
          <div className="min-w-0">
            <div className="reference-player-profile-heading">
              <h1>{profile.name}</h1>
              <span className="reference-player-profile-position" title={formatPlayerPositionLong(profile.position)}>
                {formatPlayerPosition(profile.position)}
              </span>
            </div>
            {selected && <SeasonTeams row={selected} full />}
          </div>
        </div>
        <div className="reference-player-bio">
          {(profile.birthDate || profile.birthPlace) && <span><span className="reference-bio-label">Born</span> {formatBirthDetails(profile.birthDate, profile.birthPlace)}</span>}
          {(profile.heightInInches || profile.weightInPounds) ? <span>{[profile.heightInInches ? formatHeight(profile.heightInInches) : null, profile.weightInPounds ? `${profile.weightInPounds} lb` : null].filter(Boolean).join(" · ")}</span> : null}
          {profile.shootsCatches && <span><span className="reference-bio-label">{profile.position === "G" ? "Catches" : "Shoots"}</span> {formatHandedness(profile.shootsCatches)}</span>}
          {profile.draftYear && <span><span className="reference-bio-label">Draft</span> {formatDraft(profile)}</span>}
        </div>
        {selected ? <SeasonLine row={selected} phase={phase} /> : season && career.length > 0 ? (
          <p className="mt-3 text-sm text-[var(--muted)]">
            No {phase === "playoffs" ? "playoff" : "regular-season"} statistics for {formatSeasonLabel(Math.floor(season / 10000), season % 10000)}.
          </p>
        ) : null}
      </header>
      <SeasonPhaseFilter active={phase} path={`/players/${profile.nhlPlayerId}`} params={{ season }} />
      <PlayerCareer rows={career} phase={phase} selectedSeason={selected?.seasonId} />
    </section>
    <NavigationComplete />
  </main>;
}
