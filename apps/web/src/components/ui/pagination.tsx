import { IntentLink as Link } from "@/components/ui/intent-link";

type PaginationProps = {
  path: string;
  currentPage: number;
  totalPages: number;
  params: Record<string, string | number | undefined>;
  scrollTarget: string;
  localPageKey?: string;
};

export function Pagination({
  path,
  currentPage,
  totalPages,
  params,
  scrollTarget,
  localPageKey,
}: PaginationProps) {
  if (totalPages <= 1) {
    return null;
  }

  const visiblePages = pageWindow(currentPage, totalPages);
  const href = (page: number) => buildPageHref(path, params, page, scrollTarget, localPageKey);

  return (
    <nav
      aria-label="Pagination"
      className="workspace-pagination mt-6 flex flex-wrap items-center justify-between gap-3"
    >
      <PageLink
        local={Boolean(localPageKey)}
        href={href(currentPage - 1)}
        disabled={currentPage === 1}
      >
        ← Previous
      </PageLink>
      <div className="flex flex-wrap items-center justify-center gap-1">
        {visiblePages.map((page) => (
          <Link
            local={Boolean(localPageKey)}
            key={page}
            href={href(page)}
            aria-current={page === currentPage ? "page" : undefined}
            className={`min-w-10 rounded-lg px-3 py-2 text-center text-sm font-medium transition ${
              page === currentPage
                ? "bg-[var(--accent)] text-[var(--on-accent)]"
                : "border border-[var(--border)] text-[var(--foreground-soft)] hover:border-[var(--border-strong)] hover:text-[var(--foreground)]"
            }`}
          >
            {page}
          </Link>
        ))}
      </div>
      <PageLink
        local={Boolean(localPageKey)}
        href={href(currentPage + 1)}
        disabled={currentPage === totalPages}
      >
        Next →
      </PageLink>
    </nav>
  );
}

function PageLink({
  href,
  disabled,
  local,
  children,
}: {
  href: string;
  disabled: boolean;
  local: boolean;
  children: React.ReactNode;
}) {
  return disabled ? (
    <span
      aria-disabled="true"
      className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--muted)]"
    >
      {children}
    </span>
  ) : (
    <Link
      local={local}
      href={href}
      className="rounded-lg border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--foreground-soft)] transition hover:border-[var(--border-strong)] hover:text-[var(--foreground)]"
    >
      {children}
    </Link>
  );
}

function buildPageHref(
  path: string,
  params: Record<string, string | number | undefined>,
  page: number,
  scrollTarget: string,
  pageKey = "page",
): string {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== "") {
      search.set(key, String(value));
    }
  });
  search.set(pageKey, String(page));
  return `${path}?${search.toString()}#${encodeURIComponent(scrollTarget)}`;
}

function pageWindow(currentPage: number, totalPages: number): number[] {
  const start = Math.max(1, Math.min(currentPage - 2, totalPages - 4));
  const end = Math.min(totalPages, start + 4);
  return Array.from({ length: end - start + 1 }, (_, index) => start + index);
}
