import { expect, test, type Page } from "@playwright/test";

test.skip(process.env.SPORTSBALL_RUN_WEB_FIXTURE_TESTS !== "1", "Requires synthetic database fixtures");

test("the displayed week switches locally with real links and expires on hide", async ({ page, isMobile }) => {
  await page.goto("/games?season=20252026&date=2025-10-10");
  await page.waitForFunction(() => performance.getEntriesByName("sportsball-document-content").length);
  const schedule = page.locator(".workspace-schedule-week");
  const day = (date: string) => schedule.locator(`a[href*="date=${date}"]`);
  const off = page.getByRole("heading", { name: "No games on Oct 11" });
  const game = page.locator(".slate-status a");
  let trips = 0;
  page.on("request", request => {
    if (request.isNavigationRequest() || new URL(request.url()).searchParams.has("_rsc")) trips++;
  });
  await day("2025-10-11").click();
  await expect(off).toBeVisible();
  await expect(day("2025-10-11")).toHaveAttribute("aria-current", "date");
  await expect(page).toHaveURL(/date=2025-10-11$/);
  await page.goBack();
  await expect(game).toHaveAttribute("href", /returnTo=.*2025-10-10/);
  await page.goForward();
  await expect(off).toBeVisible();
  if (isMobile) await day("2025-10-10").click();
  else await page.getByLabel("Jump to Date", { exact: true }).fill("2025-10-10");
  await expect(game).toBeVisible();
  await expect(page.locator(".slate-game strong")).toHaveText(["3", "0"]);
  expect(trips).toBe(0);
  await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
  await day("2025-10-11").click();
  await expect(off).toBeVisible();
  expect(trips).toBe(1);
  await page.getByRole("link", { name: "Next Week →" }).click();
  await expect(page).toHaveURL(/date=2025-10-18$/);
  await expect(page.getByRole("heading", { name: "No games on Oct 18" })).toBeVisible();
  expect(trips).toBe(2);
});

test.describe("Local start times", () => {
  test.use({ timezoneId: "America/Vancouver" });

  test("direct game loads switch from server time to the viewer's zone", async ({ page }) => {
    await page.goto("/games?season=20252026&date=2025-10-10");
    const time = page.locator(".slate-game time").first();
    const expected = await time.evaluate(element => new Intl.DateTimeFormat("en-CA", {
      hour: "numeric", minute: "2-digit", timeZoneName: "short",
    }).format(new Date(element.getAttribute("datetime")!)));
    await expect(time).toHaveText(expected);
  });
});

for (const theme of ["dark", "light"]) {
  test(`${theme}: simple stats navigation and completed games`, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.addInitScript(value => localStorage.setItem("sportsball-theme", value), theme);
    await page.goto("/?season=20252026");
    await expect(page).toHaveURL(/games\?season=20252026/);
    await expect(page.getByRole("heading", { name: "Games", exact: true })).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
    await expect(page.locator('.site-navigation a')).toHaveText(["Games", "Standings", "Teams", "Players", "Search"]);
    if ((page.viewportSize()?.width ?? 1280) <= 767) {
      const originalViewport = page.viewportSize()!;
      for (const width of [320, 390, 430]) {
        await page.setViewportSize({ width, height: originalViewport.height });
        const nav = page.locator(".site-navigation");
        await expect(nav).toHaveCSS("position", "fixed");
        const bar = (await nav.boundingBox())!;
        expect(bar.y + bar.height).toBeCloseTo(originalViewport.height, 0);
        for (const item of await nav.getByRole("link").all()) {
          const box = (await item.boundingBox())!;
          expect(box.width).toBeCloseTo(width / 5, 0);
          expect(box.height).toBeGreaterThanOrEqual(44);
        }
        const season = (await page.getByRole("combobox", { name: "Season", exact: true }).boundingBox())!;
        const calendar = page.getByRole("button", { name: "Calendar View", exact: true });
        const bounds = (await calendar.boundingBox())!;
        expect(bounds.x).toBeGreaterThanOrEqual(season.x + season.width + 6);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(width - 12);
        expect(bounds.height).toBeGreaterThanOrEqual(44);
        expect(Math.abs(bounds.y - season.y)).toBeLessThan(1);
        const controlStyles = await page.locator('.workspace-schedule-toolbar select, .workspace-schedule-calendar-action button').evaluateAll(elements => elements.map(element => {
          const style = getComputedStyle(element);
          return [style.fontSize, style.fontWeight, style.color, style.borderRadius];
        }));
        expect(controlStyles[0]).toEqual(controlStyles[1]);
        await expect(page.getByLabel("Jump to Date", { exact: true })).toBeHidden();
        expect(await calendar.evaluate(button => button.scrollWidth <= button.clientWidth)).toBe(true);
      }
      await page.getByRole("button", { name: "Calendar View", exact: true }).click();
      await expect(page.locator("#schedule-month-calendar")).toBeVisible();
      await page.locator("#schedule-month-calendar a").first().click();
      await expect(page.locator("#schedule-month-calendar")).toHaveCount(0);
      await expect(page.getByRole("button", { name: "Calendar View", exact: true })).toHaveAttribute("aria-expanded", "false");
      await page.setViewportSize(originalViewport);
    }
    await page.goto("/games?season=20252026&date=2025-10-10");
    const openMonth = page.getByRole("button", { name: "Calendar View", exact: true });
    await openMonth.click();
    const month = page.locator("#schedule-month-calendar");
    await expect(month.getByRole("button", { name: "Previous month" })).toBeDisabled();
    await expect(page.locator(".workspace-schedule-week")).toHaveCount(0);
    await month.getByRole("button", { name: "Next month" }).click();
    await expect(month.getByRole("heading")).toHaveText("November 2025");
    // WebKit can leave keyboard focus outside the calendar after a mouse click.
    await month.getByRole("button", { name: "Previous month" }).press("Escape");
    await expect(openMonth).toBeFocused();
    await openMonth.click();
    await expect(month.getByRole("heading")).toHaveText("October 2025");
    await month.getByRole("link", { name: /Oct 11, 0 games/ }).click();
    await expect(page.getByRole("heading", { name: "No games on Oct 11" })).toBeVisible();
    await page.getByRole("navigation", { name: "Nearest game days" }).getByRole("link", { name: /Oct 10/ }).click();
    const match = page.locator(".slate-game");
    await expect(page).toHaveURL(/date=2025-10-10/);
    await expect(match.locator("strong")).toHaveText(["3", "0"]);
    const accents = await match.locator(".slate-crest").evaluateAll(links =>
      links.map(link => {
        const stripe = getComputedStyle(link, "::before");
        return [link.getAttribute("data-team-code"), stripe.width, stripe.backgroundColor];
      }),
    );
    expect(accents.map(([code, width]) => [code, width])).toEqual([["UTA", "4px"], ["BOS", "4px"]]);
    expect(accents[0][2]).not.toEqual(accents[1][2]);
    await expect(page.getByRole("heading", { name: /^(Points leaders|League standings)$/i })).toHaveCount(0);
    const viewport = page.viewportSize()!;
    const phone = viewport.width <= 767;
    if (!phone) await page.setViewportSize({ width: 1280, height: viewport.height });
    const columns = await page.locator(".slate-grid").evaluate(grid =>
      getComputedStyle(grid).gridTemplateColumns.split(" ").length,
    );
    expect(columns).toBe(phone ? 1 : 3);
    if (!phone) await page.setViewportSize(viewport);
    const latest = page.getByRole("link", { name: "Latest results" });
    await expect(latest).toHaveCSS("border-top-width", "0px");
    await expect(latest).toHaveCSS("min-height", "44px");
    await expect(match.getByText(/30 shots/)).toBeVisible();
    await match.getByRole("link", { name: /Open game/ }).click();
    await expect(page).toHaveURL(/games\/2025020001/);
    await page.getByRole("link", { name: "Back to Games" }).click();
    await expect(page).toHaveURL(/date=2025-10-10/);
    await page.getByRole("link", { name: "Latest results" }).click();
    await expect(page).toHaveURL(/date=2026-04-20/);
    await expect(page.getByRole("complementary", { name: "Season summary" })).toHaveCount(0);
    await expect(match.getByText("Playoffs")).toBeVisible();
    await expect(match.getByRole("link", { name: /Final · OT/ })).toBeVisible();
    await page.getByRole("navigation", { name: "Primary navigation" }).getByRole("link", { name: "Teams", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Teams", exact: true })).toBeVisible();
    await expect(page.getByRole("link", { name: "Browse", exact: true })).toHaveAttribute("aria-current", "page");
    await page.getByRole("link", { name: "Basic Stats", exact: true }).click();
    await expect(page.getByRole("table")).toBeVisible();
    await page.getByRole("link", { name: "Advanced Stats", exact: true }).click();
    await expect(page).toHaveURL(/analytics.*type=teams/);
    await expect(page.getByRole("combobox", { name: "Game Situation", exact: true })).toHaveCount(0);
    await expect(page.getByText(/5-on-5 team stats from/)).toBeVisible();
    await expect(page.getByRole("link", { name: "Charts", exact: true })).toHaveCount(0);
    await page.goto("/players?season=20252026");
    await expect(page.getByRole("link", { name: "Leaders", exact: true })).toHaveAttribute("aria-current", "page");
    const points = page.getByRole("region", { name: "Points", exact: true });
    await expect(points.getByRole("link", { name: "Fixture Skater" })).toBeVisible();
    await points.getByRole("link", { name: "View all points leaders" }).click();
    await expect(page.getByRole("link", { name: "Basic Stats", exact: true })).toHaveAttribute("aria-current", "page");
    await expect(page.getByText("Fixture Skater", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Advanced Filters", { exact: true })).toHaveCount(0);
    await expect(page.getByRole("combobox", { name: "Table columns", exact: true })).toHaveCount(0);
    await expect(page.getByRole("combobox", { name: "Player Type", exact: true })).toBeVisible();
    const firstRow = page.locator("tbody tr").first();
    if ((page.viewportSize()?.width ?? 1280) <= 767) {
      expect(await firstRow.evaluate(row => row.getBoundingClientRect().height)).toBeLessThan(60);
      expect(await firstRow.locator("a").first().evaluate(link => getComputedStyle(link).fontSize)).toBe("13px");
      // Keep useful results on the first screen, with accessible touch controls.
      expect((await page.getByRole("table").boundingBox())!.y).toBeLessThan(480);
      expect((await page.getByRole("combobox", { name: "Season", exact: true }).boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    const statTabs = page.locator(".workspace-scroll-nav").getByRole("link");
    for (const link of await statTabs.all()) {
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
    await page.getByRole("link", { name: "GP", exact: true }).click();
    await expect(page.getByRole("columnheader", { name: "GP", exact: true })).toHaveAttribute("aria-sort", /^(ascending|descending)$/);
    await expect(page.getByRole("tooltip")).toHaveCount(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByText("Fixture Skater", { exact: true }).first().click();
    await expect(page.getByRole("heading", { name: "Fixture Skater", exact: true })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: /Season/ })).toBeVisible();
    await expect(page.getByRole("link", { name: "Recent Form", exact: true })).toHaveCount(0);
    const careerAlignment = await page.locator('.reference-player-career').evaluate(table => {
      const body = [...table.querySelector('tbody tr')!.children];
      const footer = [...table.querySelector('tfoot tr')!.children];
      return footer.length === body.length && footer.every((cell, index) => {
        const a = cell.getBoundingClientRect(), b = body[index].getBoundingClientRect();
        return Math.abs(a.x - b.x) < 1 && Math.abs(a.width - b.width) < 1;
      });
    });
    expect(careerAlignment).toBe(true);
    await page.getByRole("link", { name: "Back to Players" }).click();
    await expect(page).toHaveURL(/players[?].*season=20252026/);
    const search = page.locator(".site-navigation").getByRole("link", { name: "Search" });
    await search.click();
    await expect(search).toHaveAttribute("aria-current", "page");
    await page.getByRole("searchbox").fill("Skater");
    await expect(page.getByRole("link", { name: /Historical Skater/ })).toBeVisible();
    await expect(page).toHaveURL(/search[?].*season=20252026.*q=Skater/);
    const resultsUrl = page.url();
    await page.getByRole("link", { name: /Fixture Skater/ }).first().click();
    await page.getByRole("link", { name: "Back to Search Results" }).click();
    await expect(page).toHaveURL(resultsUrl);
    await expect(page.getByRole("searchbox")).toHaveValue("Skater");
    await page.goto("/games/2025020001?view=box-score");
    const column = (name: string) => page.getByRole("columnheader", { name, exact: true });
    await expect(column("Hits")).toBeVisible();
    await expect(column("CF%")).toBeVisible();
    await expect(column("FF%")).toHaveCount(0);
    await expect(page.getByRole("button", { name: /^(Standard|Detailed)$/ })).toHaveCount(0);
    await expect(column("xG%")).toBeVisible();
    if ((page.viewportSize()?.width ?? 1280) <= 767) {
      for (const button of await page.locator(".game-choices button").all()) {
        expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
    }
    await page.goto("/games/2025020001");
    await expect(page.getByText("Fixture Skater", { exact: true }).first()).toBeVisible();
    const views = page.getByRole("navigation", { name: "Game views", exact: true });
    const labels = await views.getByRole("link").allTextContents();
    const ordered = ["Scoring", "Team Stats", "Box Score", "Game Flow", "Shot Map", "Lines"];
    expect(labels).toEqual(ordered.filter(label => labels.includes(label)));
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    if ((page.viewportSize()?.width ?? 1280) <= 767) {
      expect(await views.evaluate(nav => nav.scrollWidth <= nav.clientWidth)).toBe(true);
      for (const link of await views.getByRole("link").all()) {
        const bounds = (await link.boundingBox())!;
        expect(bounds.x).toBeGreaterThanOrEqual(0);
        expect(bounds.x + bounds.width).toBeLessThanOrEqual(page.viewportSize()!.width);
        expect(bounds.height).toBeGreaterThanOrEqual(44);
      }
    }
    await page.goto("/drafts?season=20252026");
    await expect(page).toHaveURL(/teams\?season=20252026/);
    expect(errors).toEqual([]);
  });
}

test("Search keeps team context and accepts accents, codes and clearing", async ({ page }) => {
  await page.goto("/search?season=20242025");
  const field = page.getByRole("searchbox");
  await field.fill("uta");
  const club = page.getByRole("link", { name: /Utah Hockey Club/ });
  await expect(club).toHaveAttribute("href", /teams\/59\?season=20242025/);
  await field.fill("Brüins");
  await field.press("Enter");
  await expect(page.getByRole("link", { name: /Boston Bruins/ })).toBeVisible();
  await field.fill("%_");
  await expect(page.getByText(/No matches for/)).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Suggested searches" })).toHaveCount(0);
  await field.clear();
  await expect(page.getByText(/No matches for/)).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Suggested searches" })).toHaveCount(0);
});

test("standings preserve sort, group and team context", async ({ page }) => {
  await page.goto("/standings?season=20252026");
  const link = (name: string) => page.getByRole("link", { name, exact: true });
  await expect(link("Playoff Race")).toHaveCount(0);
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await expect(page.locator("tbody tr").first()).toContainText("W1");
  await expect(page.locator("tbody td:nth-child(2)").first()).toHaveCSS("position", "sticky");
  const reads: string[] = [];
  page.on("request", request => {
    if (new URL(request.url()).pathname === "/standings") reads.push(request.url());
  });
  await link("W").press("Enter");
  await expect(page).toHaveURL(/sort=wins/);
  await link("Conference").click();
  await link("Western").click();
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await page.goBack();
  await expect(link("Western")).not.toHaveAttribute("aria-current", "page");
  await page.goForward();
  await expect(link("Western")).toHaveAttribute("aria-current", "page");
  expect(reads).toEqual([]);
  await link("Utah Mammoth").click();
  await page.getByText(/Back to Standings/).click();
  await expect(link("Western")).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("columnheader", { name: "W", exact: true })).toHaveAttribute("aria-sort", "descending");
  await page.getByRole("combobox", { name: "Season" }).selectOption("20242025");
  await expect(page.getByText("No standings are available for this season.")).toBeVisible();
});

test("Standings and Teams use the same team and numeric cell styles", async ({ page }) => {
  const appearance = async (path: string) => {
    await page.goto(path);
    const row = page.locator("table.team-comparison tbody tr").first();
    return row.evaluate(tr => {
      const link = tr.querySelector(".reference-team-name")!;
      const name = getComputedStyle(link);
      const crest = link.querySelector(".team-crest")!;
      const stat = getComputedStyle(tr.querySelector("td:nth-child(4)")!);
      return {
        height: tr.getBoundingClientRect().height,
        font: name.fontSize,
        weight: name.fontWeight,
        stripe: getComputedStyle(link, "::before").width,
        crest: crest.getBoundingClientRect().width,
        stat: stat.fontSize,
        alignment: stat.textAlign,
        sticky: getComputedStyle(link.closest("td")!).position,
      };
    });
  };
  const standings = await appearance("/standings?season=20252026");
  expect(standings).toMatchObject({ stripe: "3px", sticky: "sticky", alignment: "center" });
  expect(await appearance("/teams?season=20252026&view=basic")).toEqual(standings);
});

test("standings sort indicators, focus rings and highlights stay within their columns", async ({ page }) => {
  if (page.viewportSize()!.width > 767) await page.setViewportSize({ width: 1024, height: 800 });
  await page.goto("/standings?season=20252026");
  for (const name of ["Team", "W"]) {
    const header = page.getByRole("columnheader", { name, exact: true });
    const control = header.getByRole("link");
    await control.press("Enter");
    await expect(header).toHaveAttribute("aria-sort", /^(ascending|descending)$/);
    await control.press("Escape");
    await expect(control).toBeFocused();
    await expect(control).toHaveCSS("outline-offset", "-3px");
    const column = name === "Team" ? 2 : 5;
    const highlight = await page.locator(`tbody tr:first-child td:nth-child(${column})`)
      .evaluate(cell => getComputedStyle(cell).backgroundColor);
    const adjacent = page.locator(`tbody tr:first-child td:nth-child(${column + 1})`);
    await expect(adjacent).not.toHaveCSS("background-color", highlight);
    await expect(header).toHaveCSS("border-bottom-color", await header.evaluate(el => getComputedStyle(el).color));
    await expect(header).toHaveCSS("background-color", await page.locator("thead th").first()
      .evaluate(el => getComputedStyle(el).backgroundColor));
    const clipped = await page.locator("thead th").evaluateAll(headers =>
      headers.filter(cell => {
        const icon = cell.querySelector("svg")!.getBoundingClientRect();
        const bounds = cell.getBoundingClientRect();
        return icon.width && (icon.left < bounds.left || icon.right > bounds.right);
      }).map(cell => cell.getAttribute("aria-label")),
    );
    expect(clipped).toEqual([]);
  }
});

test("Teams opens the selected season and keeps profile tabs and phases distinct", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 720 });
  const link = (name: string) => page.getByRole("link", { name, exact: true });
  await page.goto("/teams?season=20252026");
  await link("Utah Mammoth").click();
  await expect(link("Overview")).toHaveAttribute("aria-current", "page");
  await expect(page.locator(".team-match-result")).toContainText("3–0");
  await expect(page.locator(".team-standing")).toBeVisible();
  await expect(page.locator(".team-leaders")).toContainText("Fixture Skater");
  await link("Full schedule →").click();
  await expect(link("Schedule")).toHaveAttribute("aria-current", "page");
  await expect(link("3–0")).toHaveAttribute("href", /games\/2025020001/);
  await link("Roster").click();
  await expect(link("Skaters")).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("columnheader", { name: /Hits/i })).toBeVisible();
  await expect(page.getByRole("row").filter({ hasText: "Fixture Skater" }).locator("td").nth(9)).toHaveText("1");
  await link("Goalies").click();
  await expect(page.getByText("No goalies recorded for this season and phase.")).toBeVisible();
  await link("Lines").click();
  await link("Playoffs").click();
  await expect(page.getByText("Playoff line data is not available.")).toBeVisible();
  await link("Advanced").click();
  await expect(link("Advanced")).toHaveAttribute("aria-current", "page");
  await link("Overview").click();
  await expect(page.locator(".team-match-result")).toContainText("1–2 OT");
  await expect(page.locator(".team-standing")).toHaveCount(0);
  await expect(link("Playoffs")).toHaveAttribute("aria-current", "page");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test("Game detail keeps selections and handles gaps in coverage", async ({ page }) => {
  await page.goto("/games/2025020001");
  const views = page.getByRole("navigation", { name: "Game views" });
  await expect(views.getByRole("link", { name: "Box Score" })).toHaveAttribute("aria-current", "page");
  const team = page.getByRole("group", { name: "Team", exact: true }).getByRole("button").last();
  await team.click();
  await page.getByRole("button", { name: "Goalies" }).click();
  await expect(page.getByText(/No goalies recorded/)).toBeVisible();
  await page.reload();
  await expect(team).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "Goalies" })).toHaveAttribute("aria-pressed", "true");

  await page.goto("/games/2024020001?view=lines&lineMin=180");
  const minimum = page.getByRole("group", { name: "Minimum ice time" });
  await expect(minimum.getByRole("button")).toHaveText(["All", "5 min", "10 min"]);
  await expect(minimum.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "true");
  await team.click();
  await page.getByRole("button", { name: "5 min" }).click();
  await views.getByRole("link", { name: "Shot Map" }).click();
  await expect(page.getByText("Shot locations are unavailable for this game.")).toBeVisible();
  await views.getByRole("link", { name: "Lines" }).click();
  await expect(team).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "5 min" })).toHaveAttribute("aria-pressed", "true");

  await page.goto("/games?season=20262027&date=2026-10-10");
  await page.getByRole("link", { name: /^Preview / }).click();
  await expect(page).toHaveURL(/games\/2026020001/);
  await expect(page.getByRole("heading", { name: "Season Comparison" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Recent Form/ })).toBeVisible();
  await expect(page.getByText("No completed games yet.")).toHaveCount(2);
  const history = page.locator(".meetings");
  await expect(history).toContainText("Last 2 regular-season games");
  await expect(history).toContainText("leads 2–0");
  await expect(history).toContainText("won the last 2 meetings");
  await expect(history.getByRole("button")).toHaveCount(0);
  await expect(history.getByRole("link")).toHaveCount(0);
  await expect(history.getByRole("table")).toHaveCount(1);
  await expect(page.getByText(/Scheduled rest/)).toHaveCount(0);
  await expect(views).toHaveCount(0);
  await expect(page.locator(".game-side[data-winner]")).toHaveCount(0);
});

test("Player profile preserves season, phase and originating search", async ({ page }) => {
  await page.goto("/players/8470001?season=20252026&returnTo=%2Fsearch%3Fq%3DFixture");
  await expect(page.getByRole("heading", { name: "Career Stats" })).toBeVisible();
  await expect(page.locator(".career-toolbar").getByRole("link")).toHaveText(["Regular Season", "Playoffs"]);
  const season = page.locator(".profile-season");
  const row = page.locator(".reference-player-career tbody tr[data-selected]");
  await expect(season).toContainText("2025–26");
  await expect(row.locator("td").nth(5)).toHaveText("3");
  await expect(page.locator(".profile-name a")).toHaveAttribute("href", /teams\/59\?season=20252026&phase=regular/);
  await page.getByRole("link", { name: "Playoffs", exact: true }).click();
  await expect(season).toContainText("2025–26");
  await expect(row.locator("td").nth(5)).toHaveText("1");
  await expect(page).toHaveURL(/season=20252026.*phase=playoffs/);
  await expect(page.getByRole("link", { name: "Back to Search Results" })).toHaveAttribute("href", "/search?q=Fixture");
  await page.goto("/players/8470002?season=20252026");
  await expect(season).toContainText("1917–18");
  await expect(page.locator(".career-clubs a")).toHaveCount(0);
  await page.getByRole("link", { name: "Playoffs", exact: true }).click();
  await expect(page.getByText("No playoff statistics available.")).toBeVisible();
});

test("typing before JavaScript loads still runs a single search", async ({ page }) => {
  let unblock!: () => void;
  const blocked = new Promise<void>(resolve => { unblock = resolve; });
  await page.route("**/_next/static/**/*.js*", async route => {
    await blocked;
    await route.continue();
  });
  const submitted: string[] = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.pathname === "/search" && url.searchParams.has("q")) {
      submitted.push(url.searchParams.get("q")!);
    }
  });
  const field = page.getByRole("searchbox");
  try {
    await page.goto("/search?season=20252026", { waitUntil: "commit" });
    await field.pressSequentially("Skater");
    await expect(field).toHaveValue("Skater");
    expect(submitted).toEqual([]);
  } finally {
    unblock();
  }
  await expect(page.getByRole("link", { name: /Fixture Skater/ }).first()).toBeVisible();
  await expect(page).toHaveURL(/season=20252026.*q=Skater/);
  await expect(field).toHaveValue("Skater");
  expect(submitted).toEqual(["Skater"]);
});

test("fast typing issues only the latest search and slow navigation shows progress", async ({ page }) => {
  await page.goto("/search?season=20252026");
  const field = page.getByRole("searchbox");
  await expect.poll(() => page.evaluate(() =>
    performance.getEntriesByName("sportsball-document-content").length,
  )).toBe(1);
  const requests: string[] = [];
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  await page.route("**/search?**", async route => {
    const term = new URL(route.request().url()).searchParams.get("q");
    if (term) {
      requests.push(term);
      await gate;
    }
    await route.continue();
  });
  await field.fill("S");
  await field.fill("Sk");
  await field.fill("Skater");
  const progress = page.locator(".navigation-progress");
  try {
    await expect(progress).toHaveText("Loading…");
    await expect(field).toBeFocused();
  } finally {
    release();
  }
  await expect(page.getByRole("link", { name: /Fixture Skater/ }).first()).toBeVisible();
  await expect(progress).toBeEmpty();
  expect(requests).toEqual(["Skater"]);
  await field.fill("S");
  await expect(page.getByRole("region", { name: "Player search results" })).toHaveCount(0);
  await expect(page).toHaveURL(/q=S$/);
  await expect(progress).toBeEmpty();
});

test("Search accepts early typing and keeps the original page in history", async ({ page }) => {
  await page.goto("/teams?season=20252026&phase=regular");
  await expect(page.locator('[data-navigation-ready="true"]').first()).toBeAttached();
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  const requests: string[] = [];
  await page.route(url => url.pathname === "/search" && url.searchParams.has("_rsc"), async route => {
    const term = new URL(route.request().url()).searchParams.get("q") ?? "";
    requests.push(term);
    if (!term) await blocked;
    await route.continue();
  });
  try {
    await page.locator('.site-navigation a[href^="/search"]').click();
    const field = page.getByRole("searchbox");
    await expect(field).toBeInViewport();
    await field.fill("Skater");
    await expect(page.getByRole("link", { name: /^Fixture Skater\b/ }).first()).toBeVisible();
    await expect(field).toHaveValue("Skater");
    await expect(field).toBeFocused();
    await expect(page).toHaveURL(/\/search\?season=20252026&phase=regular&q=Skater$/);
    expect(requests).toEqual(["", "Skater"]);
  } finally {
    release();
  }
  await page.goBack();
  await expect(page).toHaveURL(/\/teams\?season=20252026&phase=regular$/);
  await expect(page.locator(".team-groups")).toBeVisible();
});

async function delayTeamsFromStandings(page: Page) {
  await page.goto("/standings?season=20252026");
  await expect.poll(() => page.evaluate(() =>
    performance.getEntriesByName("sportsball-document-content").length,
  )).toBe(1);
  let release!: () => void;
  const blocked = new Promise<void>(resolve => { release = resolve; });
  let visits = 0;
  await page.route(url => url.pathname === "/teams" && url.searchParams.has("_rsc"), async route => {
    visits++;
    await blocked;
    await route.continue();
  });
  const team = page.locator('.team-groups a[href^="/teams/59?"]');
  return { release, team, visits: () => visits };
}

test("Teams from matching Standings has usable links before the fresh route arrives", async ({ page }) => {
  const { release, team, visits } = await delayTeamsFromStandings(page);
  try {
    if ((page.viewportSize()?.width ?? 1280) <= 767) {
      // The synthetic table is short. Exercise the fixed bottom bar from deep in a page.
      await page.evaluate(() => {
        document.body.style.minHeight = "2200px";
        window.scrollTo(0, 700);
      });
      expect(await page.evaluate(() => scrollY)).toBeGreaterThan(0);
    }
    await page.locator('.site-navigation a[href^="/teams"]').click();
    await expect(team).toBeVisible();
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect(team).toHaveAttribute("href", /returnTo=%2Fteams%3Fseason%3D20252026/);
    await expect.poll(visits).toBe(1);
    await team.click();
    await expect(page).toHaveURL(/\/teams\/59\?/);
    await expect(page.locator(".team-match")).toBeVisible();
  } finally {
    release();
  }
  await expect(page.locator(".navigation-progress")).toBeEmpty();
});

test("Teams keeps the row under the pointer when the fresh directory arrives", async ({ page }) => {
  const { release, team } = await delayTeamsFromStandings(page);
  let point;
  try {
    // Give the short fixture room to scroll, including on desktop.
    await page.evaluate(() => { document.body.style.minHeight = "2200px"; });
    await page.locator('.site-navigation a[href^="/teams"]').click();
    await expect(team).toBeVisible();
    point = await team.evaluate(link => {
      const top = link.getBoundingClientRect().top;
      window.scrollBy({ top: Math.min(130, top / 2), behavior: "instant" });
      const rect = link.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2, scroll: scrollY };
    });
    expect(point.scroll).toBeGreaterThan(0);
  } finally {
    release();
  }
  await expect.poll(() => page.evaluate(() =>
    performance.getEntriesByName("sportsball-navigation-content").length,
  )).toBe(1);
  expect(await page.evaluate(() => scrollY)).toBe(point.scroll);
  await page.mouse.click(point.x, point.y);
  await expect(page).toHaveURL(/\/teams\/59\?/);
  await expect(page.locator(".team-match")).toBeVisible();
});

for (const action of ["open", "cancel"]) {
  test("Teams refresh mid-press lets the user " + action + " a selection", async ({ page, isMobile, browserName }) => {
    const { release, team, visits } = await delayTeamsFromStandings(page);
    // Playwright's tap combines touchstart and touchend. Split them so that
    // the server response always arrives during the gesture.
    const touch = isMobile && browserName === "chromium" ? await page.context().newCDPSession(page) : null;
    const start = await page.evaluate(() => performance.timeOrigin);
    try {
      await page.locator('.site-navigation a[href^="/teams"]').click();
      await expect(team).toBeInViewport();
      if (touch) {
        const box = (await team.boundingBox())!;
        await touch.send("Input.dispatchTouchEvent", {
          type: "touchStart", touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }],
        });
      } else {
        await team.hover();
        await page.mouse.down();
      }
      release();
      await expect(page).toHaveURL(/\/teams\?season=20252026$/);
      if (touch) {
        await touch.send("Input.dispatchTouchEvent", {
          type: action === "open" ? "touchEnd" : "touchCancel", touchPoints: [],
        });
      } else {
        if (action === "cancel") await page.mouse.move(2, 2);
        await page.mouse.up();
      }
    } finally {
      release();
      await touch?.detach();
    }
    if (action === "open") {
      await expect(page).toHaveURL(/\/teams\/59\?/);
      await expect(page.locator(".team-match")).toBeVisible();
    } else {
      await expect(page.locator('[data-scroll-content-ready^="/teams?"]')).toBeAttached();
      await expect(page).toHaveURL(/\/teams\?season=20252026$/);
    }
    await expect.poll(() => page.evaluate(() =>
      performance.getEntriesByName("sportsball-navigation-content").length,
    )).toBe(1);
    expect(await page.evaluate(() => performance.timeOrigin)).toBe(start);
    expect(visits()).toBe(1);
    await expect(page.locator(".navigation-progress")).toBeEmpty();
    if (action === "open") {
      await page.goBack();
      await expect(page).toHaveURL(/\/teams\?season=20252026$/);
      await expect(team).toBeVisible();
    }
  });
}

test("an early Teams selection survives refresh without changing the previous URL", async ({ page }) => {
  const { release, team, visits } = await delayTeamsFromStandings(page);
  const mobile = (page.viewportSize()?.width ?? 1280) <= 767;
  try {
    await page.locator('.site-navigation a[href^="/teams"]').click();
    await expect(team).toBeVisible();
    if (mobile) await page.locator(".team-jumps a").last().click();
    else await team.focus();
    await expect(page).toHaveURL(/\/standings\?season=20252026$/);
  } finally {
    release();
  }
  await expect(page).toHaveURL(mobile ? /\/teams\?season=20252026#group-1$/ : /\/teams\?season=20252026$/);
  await expect(mobile ? page.locator("#group-1") : team).toBeFocused();
  expect(visits()).toBe(1);
  await page.goBack();
  await expect(page).toHaveURL(/\/standings\?season=20252026$/);
  await expect(page.locator(".workspace-standings-table").first()).toBeVisible();
});

test("opening another tab cancels a search still waiting for typing to finish", async ({ page }) => {
  await page.goto("/search?season=20252026");
  await expect.poll(() => page.evaluate(() =>
    performance.getEntriesByName("sportsball-document-content").length,
  )).toBe(1);
  const terms: string[] = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (url.pathname === "/search" && url.searchParams.has("q")) terms.push(url.searchParams.get("q")!);
  });
  await page.route("**/players?**", async route => {
    // Keep Search mounted beyond its 150 ms typing delay.
    await new Promise(resolve => setTimeout(resolve, 400));
    await route.continue();
  });
  await page.getByRole("searchbox").fill("Skater");
  await page.locator('.site-navigation a[href^="/players"]').click();
  await expect(page).toHaveURL(/\/players\?season=20252026$/);
  await expect(page.locator(".player-leaders").first()).toBeVisible();
  expect(terms).toEqual([]);
});
