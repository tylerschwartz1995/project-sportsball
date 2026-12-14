import { renderPage } from "@/components/ui/route-loading";
import { loadTeamsPage } from '@/features/teams/directory/loader';
import type { TeamsPageProps } from '@/features/teams/directory/logic';
import { TeamsPageView } from '@/features/teams/directory/view';

export const dynamic = "force-dynamic";

export default async function TeamsPage(props: TeamsPageProps) {
  return renderPage(loadTeamsPage(props), data => <TeamsPageView {...data} />);
}
