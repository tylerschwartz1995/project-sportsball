"use strict";
const byId = id => document.getElementById(id);
const { rows, routes, refresh } = JSON.parse(byId("observations").textContent);
const trialKey = row => [row.run, row.device, row.trial].join("/");
// A timed step from a partially saved visit cannot count as a full visit.
const interrupted = new Set(rows.filter(row => row.event === "incomplete-check").map(trialKey));
const sources = {
  archive: "Local archive", fixture: "Signed-in fixture",
  production: "Production logs", check: "Release comparison",
};
const recent = refresh?.indices.map(index => rows[index]) ?? [];
const sorting = location.hash === "#sorting";
const games = location.hash === "#games";
const devices = { desktop: "Desktop", mobile: "Mobile" };
const source = byId("source"), run = byId("run"), previous = byId("previous");
const device = byId("device"), metric = byId("metric");
const byRun = new Map();
for (const row of rows) {
  if (row.event === "browser-check" && interrupted.has(trialKey(row))) continue;
  const id = row.source;
  if (!byRun.has(id)) byRun.set(id, new Map());
  const runs = byRun.get(id);
  if (!runs.has(row.run)) runs.set(row.run, []);
  runs.get(row.run).push(row);
}

const node = (tag, text, className) => {
  const element = document.createElement(tag);
  if (text != null) element.textContent = text;
  if (className) element.className = className;
  return element;
};
function options(select, items, preferred) {
  select.replaceChildren(...items.map(([value, text]) => new Option(text, value)));
  select.disabled = items.length <= 1;
  if (items.some(item => item[0] === preferred)) select.value = preferred;
}

const number = new Intl.NumberFormat("en", { maximumFractionDigits: 1 });
const format = value => value == null ? "—" : number.format(value);
const ms = value => value == null ? "—" : format(value) + " ms";
const ratio = value => value == null ? "—" : format(value) + "%";
const stamp = value => value.length === 10 ? value + " UTC" :
  new Date(value).toLocaleString("en-CA", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false });
const values = (items, field) => items.map(item => item[field]).filter(Number.isFinite);
function percentile(items, field, p = .5) {
  const series = values(items, field).sort((a,b) => a-b);
  if (!series.length) return null;
  if (p === .5 && series.length % 2 === 0) return (series[series.length/2 - 1] + series[series.length/2])/2;
  return series[Math.ceil(series.length*p)-1];
}
const sum = (items, field) => values(items, field).reduce((a,b) => a+b, 0);
const max = (items, field) => percentile(items, field, 1);
function groups(items) {
  const result = new Map();
  for (const item of items) {
    if (!result.has(item.route)) result.set(item.route, []);
    result.get(item.route).push(item);
  }
  return result;
}
const byCount = count => `${format(count)} sample${count === 1 ? "" : "s"}`;
const pageFields = new Set(["requests", "nodes", "bytes", "queries"]);
const measurements = [
  ["browser-check", "Browser steps", "Elapsed time from a browser action to visible content, including automation overhead. Only completed runs are timed."],
  ["NAV_CONTENT", "Page navigation", "Click to the resolved destination, including rendering and two animation frames."],
  ["TAB_CONTENT", "Tab ready", "Local benchmark from click to a visible, enabled Search field or Teams link. Page navigation separately measures the resolved route."],
  ["SORT_CONTENT", "Column sorting", "Local benchmark from a column click or tap until the reordered table has rendered and two frames have passed."],
  ["GAME_CONTENT", "Games interactions", "Time to visible content. The first scoreboard and full game details are separate. A return measures the recent page when available. Page navigation includes revalidation."],
  ["PAGE_CONTENT", "Initial page load", "Start of document request to visible, interactive primary content."],
  ["SEARCH_CONTENT", "Search results", "Last input to visible results, including the typing delay."],
  ["responseMs", "Response received", "Submission to end of the matching response. Includes network, server time and data transfer."],
  ["renderMs", "After response", "Time from a matched response finishing to the content marker."],
  ["debounceMs", "Search typing delay", "Time between the last keystroke and the search request."],
  ["requests", "Background requests", "Automatic page requests before any interaction."],
  ["nodes", "Page elements", "Number of HTML elements in the loaded document."],
  ["bytes", "HTML transfer", "Compressed document transfer in bytes, excluding scripts, images and stylesheets."],
  ["queries", "Initial SQL calls", "Database calls during each document load, including work from background requests."],
  ["page-read", "Page data", "Time inside the server data loader. Streamed game panels are measured separately."],
  ["session-check", "Session checks", "Session validation on authorized page requests."],
  ["poolWaitMs", "Connection wait", "Time waiting for a database connection, including connection setup."],
  ["executionMs", "SQL execution", "Time spent executing a database query after obtaining a connection."],
  ["LCP", "Largest paint", "Largest contentful paint on the initial page."],
  ["INP", "Interaction delay", "Interaction to next paint on the page."],
  ["TTFB", "First byte", "Time to first byte on the initial document."],
  ["FCP", "First paint", "First contentful paint on the initial page."],
  ["CLS", "Layout shift", "Cumulative layout shift score. Lower is better."],
  ["FID", "First input", "Delay before handling the first input."],
];
function measured(items, key) {
  if (key === "GAME_CONTENT") {
    return items.flatMap(row => {
      if (row.name === key) return [row];
      if (row.source !== "production" || !row.gameStep ||
          !["PAGE_CONTENT", "NAV_CONTENT"].includes(row.name)) return [];
      const step = { ...row, route: "games/" + row.gameStep };
      if (row.previewMs == null) return [step];
      if (row.gameStep === "open") return [step, { ...row, route: "games/scoreboard", value: row.previewMs }];
      if (row.gameStep === "return" || row.gameStep === "reopen") step.value = row.previewMs;
      return [step];
    });
  }
  if (pageFields.has(key)) return items.filter(r => r.event === "page-budget" && Number.isFinite(r[key]));
  if (key.endsWith("Ms")) return items.filter(r => Number.isFinite(r[key]));
  return items.filter(r => r.name === key || r.event === key);
}
function seriesField(key) {
  if (key.endsWith("Ms") || pageFields.has(key)) return key;
  return key === "page-read" || key === "session-check" ? "durationMs" : "value";
}

function change(value) {
  if (value == null) return "—";
  const sign = value > 0 ? "+" : "";
  return node("span", sign + ratio(value), value > 0 ? "negative" : value < 0 ? "positive" : "");
}

function bars(median, tail, peak, unit) {
  const result = node("div", null, "bars");
  const track = node("span", null, "track");
  track.setAttribute("aria-hidden", "true");
  const right = node("span", null, "tail");
  right.style.width = (100 * tail / (peak || 1)) + "%";
  const left = node("span", null, "middle");
  left.style.width = (100 * median / (tail || 1)) + "%";
  right.append(left);
  track.append(right);
  result.append(track, node("span", unit(median)));
  return result;
}

function trend(points, unit) {
  if (points.length < 2) return "—";
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("role", "img");
  svg.setAttribute("class", "trend");
  const label = points.map(p => stamp(p.run) + " " + unit(p.value)).join(", ");
  svg.setAttribute("aria-label", label);
  svg.setAttribute("viewBox", "0 0 96 26");
  const title = document.createElementNS(svg.namespaceURI, "title");
  title.textContent = label;
  svg.append(title);
  const line = document.createElementNS(svg.namespaceURI, "polyline");
  const peak = Math.max(1, ...points.map(p => p.value));
  line.setAttribute("points", points.map((p, i) => `${3 + i*90/(points.length-1)},${23 - 20*p.value/peak}`).join(" "));
  line.setAttribute("fill", "none");
  line.setAttribute("stroke", "currentColor");
  line.setAttribute("stroke-width", "2");
  svg.append(line);
  return svg;
}

// Each column contains a label, raw sort key and optional display function.
function table(title, data, columns, initial) {
  const container = node("div", null, "scroll");
  container.tabIndex = 0;
  container.setAttribute("role", "region");
  container.setAttribute("aria-label", title);
  const el = node("table");
  el.append(node("caption", title, "visually-hidden"));
  const headers = el.createTHead().insertRow();
  const body = el.createTBody();
  let active = initial, ascending = false;
  function sort() {
    columns.forEach(([,key], index) => {
      if (!key) return;
      const cell = headers.cells[index];
      const selected = active === key;
      cell.setAttribute("aria-sort", selected ? (ascending ? "ascending" : "descending") : "none");
      cell.querySelector("span").textContent = selected ? (ascending ? " ↑" : " ↓") : " ↕";
    });
    data.sort((a,b) => {
      const left = a[active], right = b[active];
      if (left == null || right == null) return left === right ? 0 : left == null ? 1 : -1;
      const delta = typeof left === "string" ? left.localeCompare(right) : left - right;
      return (ascending ? delta : -delta) || a.label.localeCompare(b.label);
    });
    body.replaceChildren();
    for (const row of data) {
      const line = body.insertRow();
      for (const [,key, output] of columns) {
        line.insertCell().append(output ? output(row[key], row) : key === "label" ? row.label : format(row[key]));
      }
    }
  }
  for (const [label, key] of columns) {
    const th = node("th");
    th.scope = "col";
    if (key) {
      const button = node("button", label);
      const arrow = node("span");
      arrow.setAttribute("aria-hidden", "true");
      button.append(arrow);
      button.onclick = () => {
        ascending = active === key ? !ascending : key === "label";
        active = key;
        sort();
      };
      th.append(button);
    } else th.textContent = label;
    headers.append(th);
  }
  sort();
  container.append(el);
  return container;
}

function panel(title, note, items, summarize, columns, sort, labels = routes) {
  if (!items.length) return;
  const section = node("section");
  const heading = node("div", null, "panel-heading");
  const copy = node("div");
  copy.append(node("h2", title), node("p", note));
  heading.append(copy);
  const data = Array.from(groups(items), ([route, group]) => ({ label: labels[route], ...summarize(group) }));
  section.append(heading, table(title, data, [[labels === routes ? "Destination" : "Time since check", "label"], ...columns], sort));
  byId("panels").append(section);
}

const filtered = items => items.filter(row => !device.value || row.device === device.value);
function currentRows() {
  return run.value === "recent" ? recent : byRun.get(source.value).get(run.value);
}
function showLatency() {
  const runs = byRun.get(source.value);
  const key = metric.value;
  if (!key) return;
  const field = seriesField(key);
  const unit = pageFields.has(key) ? format : key === "CLS" ? v => v == null ? "—" : v.toFixed(3) : ms;
  const earlier = groups(measured(filtered(runs.get(previous.value) ?? []), key));
  const series = Array.from(runs.keys()).sort().filter(id => run.value !== "recent" && id <= run.value).slice(-12)
    .map(id => ({ run: id, groups: groups(measured(filtered(runs.get(id)), key)) }));
  const data = Array.from(groups(measured(filtered(currentRows()), key)), ([route, group]) => {
    const median = percentile(group, field);
    const prior = percentile(earlier.get(route) ?? [], field);
    const points = series.map(s => ({ run: s.run, value: percentile(s.groups.get(route) ?? [], field) }))
      .filter(p => p.value != null);
    return {
      label: routes[route], count: group.length, median, p95: percentile(group, field, .95), prior,
      delta: prior ? (median - prior) * 100 / prior : null, points,
    };
  });
  const peak = max(data, "p95");
  byId("latency-title").textContent = pageFields.has(key) ? "Page weight by destination" :
    key === "CLS" ? "Layout stability by destination" : "Latency by destination";
  byId("scope").textContent = measurements.find(item => item[0] === key)[2] +
    " Dark bars show the median. Lighter bars extend to the 95th percentile.";
  byId("latencies").replaceChildren(table("Destination timing", data, [
    ["Destination", "label"], ["Samples", "count"],
    ["Median", "median", (v, r) => bars(v, r.p95, peak, unit)], ["P95", "p95", unit],
    ["Prior median", "prior", unit], ["Change", "delta", change],
    ["Trend", null, (_, r) => trend(r.points, unit)],
  ], "p95"));
}

function trialTotals(items) {
  const totals = new Map();
  for (const item of items) {
    if (item.event !== "browser-check") continue;
    const id = trialKey(item);
    totals.set(id, (totals.get(id) ?? 0) + item.value);
  }
  return Array.from(totals.values(), value => ({ value }));
}

function show() {
  const items = filtered(currentRows());
  const queries = items.filter(r => r.event === "database-query" || r.event === "slow-database-query");
  const slow = items.filter(r => r.event === "slow-database-query");
  const reads = measured(items, "page-read");
  const visits = measured(items, "NAV_CONTENT");
  const sessions = measured(items, "session-check");
  const budgets = measured(items, "page-budget");
  const production = source.value === "production";
  const comparison = source.value === "check";
  const onlySlow = slow.length && slow.length === items.length;
  const notice = byId("notice");
  notice.className = onlySlow ? "caution" : "";
  notice.textContent = comparison
    ? "Timed visits to the live site, including browser automation time. Compare runs that visited the same destinations in the same order. Interrupted visits are excluded."
    : onlySlow
    ? "This export only includes slow database calls. The figures below describe those calls. They cannot estimate typical page speed."
    : production ? "Browser timings are sampled. Choose All devices for server data. Logged slow queries may include background cache updates."
    : "Three fresh browser contexts per device. Desktop starts with an empty server cache. Mobile uses a warm server, 120 ms of network latency and 4× CPU slowdown.";
  if (run.value === "recent") {
    notice.textContent = "Checked " + stamp(refresh.checkedAt) + " local time · Live release at that time · Previous 55 minutes. " +
      (refresh.limited ? "Reached the 500-request limit. Some earlier activity may be missing. " : "") +
      notice.textContent;
  } else if (production) notice.textContent += " A UTC day can include multiple releases.";
  const latest = items.at(-1).recordedAt;
  const when = production ? latest.slice(0, 19).replace("T", " ") + " UTC" : stamp(latest);
  byId("range").textContent = format(items.length) + " measurements · Last recorded " + when;
  const main = byId("summary");
  main.replaceChildren();
  function stat(label, value, detail) {
    const block = node("div");
    block.append(node("b", label), node("strong", value), node("span", detail));
    main.append(block);
  }
  if (comparison) {
    const totals = trialTotals(items);
    const prior = trialTotals(filtered(byRun.get("check").get(previous.value) ?? []));
    const completed = byCount(totals.length);
    const interruptions = new Set(items.filter(row => row.event === "incomplete-check").map(trialKey)).size;
    const median = percentile(totals, "value"), before = percentile(prior, "value");
    stat("Full visit", ms(median), "Median · " + completed);
    stat("Prior visit", ms(before), "Median · " + byCount(prior.length));
    stat("Change", before && median != null ? ratio((median - before) * 100 / before) : "—", "Median visit time");
    stat("Interrupted", format(interruptions), "Excluded from timing");
  } else if (onlySlow) {
    stat("Slow calls", format(slow.length), "In the imported window");
    stat("Pool wait", ms(percentile(slow, "poolWaitMs", .95)), "95th percentile");
    stat("SQL execution", ms(percentile(slow, "executionMs", .95)), "95th percentile");
    stat("Slowest call", ms(max(slow, "durationMs")), "Wait and execution");
  } else if (production && !visits.length && !measured(items, "PAGE_CONTENT").length && (reads.length || sessions.length)) {
    stat("Page data", ms(percentile(reads, "durationMs")), "Median · " + byCount(reads.length));
    stat("Session check", ms(percentile(sessions, "durationMs")), "Median · " + byCount(sessions.length));
    stat("Peak wait", ms(max(reads, "maxPoolWaitMs")), "Inside page reads");
    stat("Slow calls", format(slow.length), "Including background work");
  } else {
    const cacheHits = sum(reads, "cacheHits"), fills = sum(reads, "cacheFills");
    const nav = visits.length ? visits : measured(items, "PAGE_CONTENT");
    stat(visits.length ? "Navigation" : "Page load", ms(percentile(nav, "value")), "Median · " + byCount(nav.length));
    stat("95th percentile", ms(percentile(nav, "value", .95)), visits.length ? "Page navigation" : "Page load");
    const searches = measured(items, "SEARCH_CONTENT");
    stat("Search results", ms(percentile(searches, "value")), "Median · " + byCount(searches.length));
    stat("Cache hit rate", ratio(cacheHits + fills ? 100 * cacheHits / (cacheHits + fills) : null), reads.length ? `${cacheHits} hits · ${fills} fills` : "No server data");
  }
  const available = measurements.filter(([key]) => measured(items, key).length);
  options(metric, available, metric.value || (games ? "GAME_CONTENT" : sorting ? "SORT_CONTENT" : ""));
  byId("latency").hidden = !available.length;
  showLatency();
  byId("panels").replaceChildren();
  panel("Server activity", "The longest wait and execution time in each read are tracked separately. Parallel queries may overlap.",
    reads, group => ({
      count: group.length, p95: percentile(group, "durationMs", .95), sql: sum(group, "queries"),
      hits: sum(group, "cacheHits"), fills: sum(group, "cacheFills"), shared: sum(group, "sharedReads"),
      wait: max(group, "maxPoolWaitMs"), sqlTime: max(group, "maxExecutionMs"), queue: max(group, "maxQueued"),
    }), [
      ["Reads", "count"], ["P95", "p95", ms], ["Queries", "sql"], ["Hits", "hits"], ["Fills", "fills"],
      ["Shared", "shared"], ["Peak wait", "wait", ms], ["Peak SQL", "sqlTime", ms], ["Queued", "queue"],
    ], "p95");
  panel(production ? "Recorded database calls" : "Database calls",
    production ? "Includes background updates. Slow calls can finish after the user sees a page. Routine queries below the logging threshold are usually absent." : "All timed SQL calls in this test. Peak queue counts callers waiting for a connection.",
    queries, group => ({
      count: group.length, slow: group.filter(r => r.event === "slow-database-query").length,
      wait: percentile(group, "poolWaitMs", .95), sql: percentile(group, "executionMs", .95),
      peak: max(group, "durationMs"), queue: max(group, "queued"), rows: max(group, "rowCount"),
    }), [
      ["Calls", "count"], ["Slow", "slow"], ["P95 wait", "wait", ms], ["P95 SQL", "sql", ms],
      ["Slowest total", "peak", ms], ["Peak queue", "queue"], ["Max rows", "rows"],
    ], "peak");
  panel("Session checks", source.value === "fixture" ? "The test provider runs on this computer. Hosted latency will differ." : "Authorized application requests, measured before loading page data.",
    sessions, group => ({ count: group.length, p50: percentile(group, "durationMs"), p95: percentile(group, "durationMs", .95) }),
    [["Checks", "count"], ["Median", "p50", ms], ["P95", "p95", ms]], "p95");
  const gaps = sessions.filter(row => row.activity).map(row => ({ ...row, route: row.activity }));
  const periods = { first: "First on instance", recent: "Under 10 seconds", pause: "10 seconds to 5 minutes", idle: "5 minutes or more" };
  panel("Session checks after inactivity", "Time since the previous check on this server instance, across all users. A gap alone cannot confirm that the database was asleep.",
    gaps,
    group => ({ count: group.length, p50: percentile(group, "durationMs"), p95: percentile(group, "durationMs", .95) }),
    [["Checks", "count"], ["Median", "p50", ms], ["P95", "p95", ms]], "p95", periods);
  const loans = gaps.filter(row => row.checkouts);
  const located = loans.filter(row => row.sessionRegion);
  const placement = located.length
    ? format(located.filter(row => row.sessionRegion === "pdx1").length) + " of " + format(located.length) + " checks with a known region ran in Oregon. "
    : "";
  panel("Session database connections", placement +
    "Wait includes opening a connection or waiting for one to become free. Held covers work while using it, including any renewal. Each session is verified again.",
    loans, group => ({
      count: group.length, reused: 100 * (1 - sum(group, "newConnections") / sum(group, "checkouts")),
      wait: percentile(group, "poolWaitMs"), tail: percentile(group, "poolWaitMs", .95),
      held: percentile(group, "heldMs"), total: percentile(group, "durationMs"),
    }), [["Checks", "count"], ["Reused", "reused", ratio], ["Median wait", "wait", ms], ["P95 wait", "tail", ms],
      ["Median held", "held", ms], ["Median check", "total", ms]], "tail", periods);
  panel("Page weight", "Highest observed counts per initial page. Transfer covers the compressed HTML document. Background counts automatic route requests.",
    budgets, group => ({ count: group.length, sql: max(group, "queries"), background: max(group, "requests"),
      nodes: max(group, "nodes"), bytes: max(group, "bytes") }),
    [["Opens", "count"], ["SQL", "sql"], ["Background", "background"], ["Elements", "nodes"], ["Bytes", "bytes"]], "nodes");
  panel("Read failures", "Errors captured during the selected window.", items.filter(r => r.event.endsWith("-error")),
    group => ({ errors: group.length }), [["Failures", "errors"]], "errors");
}

function pickRun() {
  const runs = byRun.get(source.value);
  const earlier = Array.from(runs.keys()).filter(id => run.value !== "recent" && id < run.value).sort().reverse();
  // Older runs may predate an interaction. Shortcuts compare like runs.
  const compare = games ? "GAME_CONTENT" : sorting ? "SORT_CONTENT" : "";
  const compatible = compare && earlier.find(id => measured(runs.get(id), compare).length);
  const baseline = compatible || (source.value === "archive" ? earlier.at(-1) : earlier[0]);
  options(previous, [...earlier.map(id => [id, stamp(id)]), ["", "None"]], baseline ?? "");
  const choices = Object.entries(devices).filter(([id]) => currentRows().some(r => r.device === id));
  options(device, [["", "All devices"], ...choices], device.options.length ? device.value :
    source.value === "production" ? "" : "desktop");
  show();
}
function pickSource() {
  const ids = Array.from(byRun.get(source.value).keys()).sort().reverse();
  device.replaceChildren();
  metric.replaceChildren();
  const choices = ids.map(id => [id, stamp(id)]);
  if (source.value === "production" && recent.length) choices.unshift(["recent", "Latest refresh"]);
  options(run, choices);
  pickRun();
}
options(source, Object.entries(sources).filter(([id]) => byRun.has(id)),
  sorting || games ? "archive" : location.hash === "#check" ? "check" : refresh || location.hash === "#production" ? "production" : "");
source.onchange = pickSource;
run.onchange = pickRun;
previous.onchange = device.onchange = show;
metric.onchange = () => {
  const runs = byRun.get(source.value);
  if (previous.value && !measured(runs.get(previous.value) ?? [], metric.value).length) {
    const match = Array.from(previous.options).find(o => measured(runs.get(o.value) ?? [], metric.value).length);
    if (match) previous.value = match.value;
  }
  showLatency();
};
pickSource();
