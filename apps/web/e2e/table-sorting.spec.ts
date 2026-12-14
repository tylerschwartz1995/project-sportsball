import { expect, test, type Page } from "@playwright/test";

test.skip(process.env.SPORTSBALL_RUN_WEB_FIXTURE_TESTS !== "1", "Requires synthetic database fixtures");

async function openTable(page: Page, path: string) {
  await page.goto(path);
  await page.waitForFunction(() => performance.getEntriesByName("sportsball-document-content").length);
  const requests: string[] = [];
  page.on("request", request => {
    const url = new URL(request.url());
    if (request.isNavigationRequest() || url.searchParams.has("_rsc")) requests.push(url.pathname);
  });
  return requests;
}

test("player sorting keeps URL, filters, keyboard focus and history in sync", async ({ page }) => {
  const requests = await openTable(page, "/players?season=20252026&phase=regular&view=basic&position=F&page=5");
  const region = page.locator("#player-results .responsive-table-scroll");
  const narrow = page.viewportSize()!.width < 800;
  await expect(region).toHaveAttribute("data-overflow", String(narrow));
  const goals = page.getByRole("columnheader", { name: "G", exact: true });
  const link = goals.getByRole("link");
  await link.focus();
  await page.keyboard.press("Enter");
  await expect(goals).toHaveAttribute("aria-sort", "descending");
  await expect(link).toBeFocused();
  await expect(region).toHaveJSProperty("tabIndex", narrow ? 0 : -1);
  const sorted = new URL(page.url());
  expect(sorted.searchParams.get("page")).toBeNull();
  expect(sorted.searchParams.get("position")).toBe("F");
  expect(sorted.searchParams.get("sort")).toBe("goals");
  expect(sorted.searchParams.get("dir")).toBe("desc");
  const player = page.locator("#player-results tbody a").first();
  await expect(player).toHaveAttribute("href", /returnTo=/);
  const profile = new URL((await player.getAttribute("href"))!, sorted);
  expect(profile.searchParams.get("returnTo")).toBe(sorted.pathname + sorted.search);

  await link.click();
  await expect(goals).toHaveAttribute("aria-sort", "ascending");
  await page.goBack();
  await expect(goals).toHaveAttribute("aria-sort", "descending");
  await page.goForward();
  await expect(goals).toHaveAttribute("aria-sort", "ascending");
  expect(requests).toEqual([]);
  await page.reload();
  await expect(goals).toHaveAttribute("aria-sort", "ascending");
  await page.getByRole("combobox", { name: "Position" }).selectOption("D");
  await expect(page.getByText("No players match these filters.")).toBeVisible();
  expect(new URL(page.url()).searchParams.get("sort")).toBe("goals");
  expect(new URL(page.url()).searchParams.get("dir")).toBe("asc");
});

for (const [path, key, label] of [
  ["/players/8470001/games", "points", "PTS"],
  ["/teams/59/games", "shots", "SOG"],
]) {
  test(`${path} sorts and resizes the log locally and respects the selected phase`, async ({ page }) => {
    const requests = await openTable(page, path + "?season=20252026&phase=regular&page=2");
    const header = page.getByRole("columnheader", { name: label, exact: true });
    const rows = page.getByLabel("Rows per page");
    await header.getByRole("link").click();
    await expect(header).toHaveAttribute("aria-sort", "descending");
    await rows.getByRole("link", { name: "50", exact: true }).click();
    await expect(rows.getByRole("link", { name: "50", exact: true })).toHaveAttribute("aria-current", "true");
    const url = new URL(page.url());
    expect(url.searchParams.get("sort")).toBe(key);
    expect(url.searchParams.get("direction")).toBe("desc");
    expect(url.searchParams.has("page")).toBe(false);
    expect(url.hash).toBe("#game-log-results");
    expect(requests).toEqual([]);
    await page.reload();
    await expect(header).toHaveAttribute("aria-sort", "descending");
    const game = page.locator("#game-log-results tbody a").first();
    await expect(game).toHaveAttribute("href", /^\/games\/2025020001/);
    await page.getByRole("link", { name: "Playoffs", exact: true }).click();
    await expect(game).toHaveAttribute("href", /^\/games\/2025030111/);
    await expect(page.locator("#game-log-results tbody tr")).toHaveCount(1);
  });
}
