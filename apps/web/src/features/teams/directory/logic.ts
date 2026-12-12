

export type TeamsPageProps = {
  searchParams: Promise<{
    season?: string | string[];
    view?: string | string[];
    phase?: string | string[];
  }>;
};
