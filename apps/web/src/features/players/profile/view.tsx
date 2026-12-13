import { formatSeasonLabel } from "@/contracts/season";
import { ReturnLink } from "@/components/ui/exploration-link";
import { NavigationComplete } from "@/components/shell/navigation-metrics";
import { SiteHeader } from "@/components/shell/site-header";
import { SeasonPhaseFilter } from "@/features/league/season-phase-filter";
import { PlayerCareer, SeasonTeams } from "@/features/players/player-career";
import { TeamLogoStack } from "@/features/teams/team-logo";
import { formatPlayerPositionLong } from "@/lib/player-position";
import type { loadPlayerPage } from './loader';
import { formatBirthDetails, formatDraft, formatHandedness, formatHeight } from './logic';

export function PlayerPageView({ phase, season, selected, profile, career }: Awaited<ReturnType<typeof loadPlayerPage>>) {
  const teams = selected?.clubs ?? [];
  return <main className="player-profile mx-auto min-h-screen w-full max-w-7xl px-4 py-6 sm:px-8 lg:px-10">
    <SiteHeader active="players" />
    <section className="py-8">
      <ReturnLink fallback={`/players?phase=${phase}${season ? `&season=${season}` : ""}`} />
      <header className="modern-player-identity profile-heading" data-team-code={teams.length === 1 ? teams[0].abbreviation : undefined}>
        <div className="profile-name" data-multiple={teams.length > 1 || undefined}>
          {teams.length > 0 && <TeamLogoStack teams={teams} size={teams.length > 1 ? "compact" : "profile"} prominent />}
          <h1>{profile.name}</h1>
          <div className="profile-season">
            {profile.position && <span>{formatPlayerPositionLong(profile.position)}</span>}
            {selected && <>
              <span>{formatSeasonLabel(Math.floor(selected.seasonId / 10000), selected.seasonId % 10000)}</span>
              <SeasonTeams row={selected} full />
            </>}
          </div>
        </div>
        <div className="profile-bio">
          {(profile.birthDate || profile.birthPlace) && <span>Born {formatBirthDetails(profile.birthDate, profile.birthPlace)}</span>}
          {(profile.heightInInches || profile.weightInPounds) ? <span>{[profile.heightInInches ? formatHeight(profile.heightInInches) : null, profile.weightInPounds ? `${profile.weightInPounds} lb` : null].filter(Boolean).join(" · ")}</span> : null}
          {profile.shootsCatches && <span>{profile.position === "G" ? "Catches" : "Shoots"} {formatHandedness(profile.shootsCatches)}</span>}
          {profile.draftYear && <span>Draft {formatDraft(profile)}</span>}
        </div>
        {!selected && season && career.length > 0 ? (
          <p className="mt-3 text-sm text-[var(--muted)]">
            No {phase === "playoffs" ? "playoff" : "regular-season"} statistics for {formatSeasonLabel(Math.floor(season / 10000), season % 10000)}.
          </p>
        ) : null}
      </header>
      <div className="career-toolbar">
        <h2>Career Stats</h2>
        <SeasonPhaseFilter active={phase} path={`/players/${profile.nhlPlayerId}`} params={{ season }} />
      </div>
      <PlayerCareer rows={career} phase={phase} selectedSeason={selected?.seasonId} />
    </section>
    <NavigationComplete />
  </main>;
}
