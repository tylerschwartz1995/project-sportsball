"use client";

import {
  createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo,
  useState, type ReactNode,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { PendingTab } from "@/components/shell/tab-intent";
import { ViewTabs, type ViewTab } from "@/components/ui/view-tabs";
import { GamesReady, useExpiredSelection } from "../recent-page";
import { requestedGameView, type GameView } from "./logic";

type Panel = { revision: string; content: ReactNode; until: number };
type Panels = Partial<Record<GameView, Panel>>;
const History = createContext<{
  panels: Panels;
  save: (view: GameView, panel: Panel) => void;
} | null>(null);
const OnReady = createContext<(() => void) | null>(null);

export function GamePanelHistory({ children }: { children: ReactNode }) {
  const [panels, setPanels] = useState<Panels>({});
  const save = useCallback((view: GameView, panel: Panel) => {
    setPanels(previous => previous[view]?.content === panel.content
      ? previous : { ...previous, [view]: panel });
  }, []);
  useEffect(() => {
    // Back/forward may still refer to a local history entry. Keep its content
    // for history restoration, but require a new read on the next tab click.
    function expire() {
      setPanels(previous => Object.fromEntries(
        Object.entries(previous).map(([key, panel]) => [key, { ...panel, until: 0 }]),
      ));
    }
    document.addEventListener("visibilitychange", expire);
    return () => document.removeEventListener("visibilitychange", expire);
  }, []);
  const value = useMemo(() => ({ panels, save }), [panels, save]);
  return <History value={value}>{children}</History>;
}

export function GamePanels({ tabs, view, revision, children }: {
  tabs: ViewTab<GameView>[];
  view: GameView;
  revision: string;
  children: ReactNode;
}) {
  const history = useContext(History);
  const { refreshing, checkOnReturn } = useExpiredSelection(children);
  const preview = useContext(PendingTab);
  const search = useSearchParams();
  const router = useRouter();
  const requested = requestedGameView(search.get("view") ?? undefined, search.get("advancedView") ?? undefined);
  const active = !preview && tabs.some(tab => tab.id === requested) ? requested : view;
  const save = history?.save;
  const remember = useCallback(() => {
    save?.(view, { content: children, revision, until: performance.now() + 30_000 });
  }, [save, view, children, revision]);
  const saved = history?.panels[active];
  const missing = active !== view && saved?.revision !== revision;
  useEffect(() => {
    // A back navigation can restore a local URL after the layout was evicted.
    if (missing) router.refresh();
  }, [missing, router]);
  function local(url: URL) {
    const target = requestedGameView(url.searchParams.get("view") ?? undefined, undefined);
    const panel = history?.panels[target];
    if (preview || panel?.revision !== revision) return false;
    if (performance.now() < panel.until) return true;
    if (target === view) checkOnReturn(url);
    return false;
  }
  return (
    <>
      <ViewTabs active={active} ariaLabel="Game views" tabs={tabs} local={local} />
      <OnReady value={active === view && !preview ? remember : null}>
        {missing || refreshing ? <p role="status">Loading game details…</p> : active === view ? children : saved?.content}
      </OnReady>
    </>
  );
}

/** Never save an unresolved streamed panel or extend a hit's lifetime. */
export function GamePanelReady() {
  const remember = useContext(OnReady);
  useLayoutEffect(() => { remember?.(); }, [remember]);
  return <GamesReady />;
}
