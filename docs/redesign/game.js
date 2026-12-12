// Offline fixtures. One event list supplies the scoring log, player totals,
// shot map, comparative stats and flow for each of the twelve final games.
const rosters = [
  "Nick Suzuki|Cole Caufield|Juraj Slafkovský|Kirby Dach|Alex Newhook|Josh Anderson|Lane Hutson|Mike Matheson|Kaiden Guhle|Alexandre Carrier|Sam Montembeault",
  "Auston Matthews|William Nylander|Matthew Knies|John Tavares|Max Domi|Bobby McMann|Morgan Rielly|Jake McCabe|Chris Tanev|Oliver Ekman-Larsson|Joseph Woll",
  "David Pastrňák|Pavel Zacha|Elias Lindholm|Casey Mittelstadt|Morgan Geekie|Viktor Arvidsson|Charlie McAvoy|Hampus Lindholm|Nikita Zadorov|Andrew Peeke|Jeremy Swayman",
  "Artemi Panarin|Mika Zibanejad|J.T. Miller|Vincent Trocheck|Alexis Lafrenière|Will Cuylle|Adam Fox|Vladislav Gavrikov|Will Borgen|Braden Schneider|Igor Shesterkin",
  "Connor McDavid|Leon Draisaitl|Zach Hyman|Ryan Nugent-Hopkins|Matt Savoie|Vasily Podkolzin|Evan Bouchard|Mattias Ekholm|Darnell Nurse|Brett Kulak|Stuart Skinner",
  "Elias Pettersson|Brock Boeser|Jake DeBrusk|Conor Garland|Filip Chytil|Kiefer Sherwood|Quinn Hughes|Filip Hronek|Tyler Myers|Marcus Pettersson|Thatcher Demko",
  "Nathan MacKinnon|Martin Nečas|Artturi Lehkonen|Brock Nelson|Valeri Nichushkin|Gabriel Landeskog|Cale Makar|Devon Toews|Josh Manson|Samuel Girard|Mackenzie Blackwood",
  "Mikko Rantanen|Jason Robertson|Roope Hintz|Matt Duchene|Wyatt Johnston|Jamie Benn|Miro Heiskanen|Thomas Harley|Esa Lindell|Ilya Lyubushkin|Jake Oettinger",
  "Kyle Connor|Mark Scheifele|Gabriel Vilardi|Cole Perfetti|Adam Lowry|Alex Iafallo|Josh Morrissey|Dylan DeMelo|Neal Pionk|Dylan Samberg|Connor Hellebuyck",
  "Nazem Kadri|Matt Coronato|Jonathan Huberdeau|Mikael Backlund|Blake Coleman|Connor Zary|MacKenzie Weegar|Rasmus Andersson|Kevin Bahl|Zayne Parekh|Dustin Wolf",
  "Aleksander Barkov|Sam Reinhart|Carter Verhaeghe|Matthew Tkachuk|Sam Bennett|Brad Marchand|Gustav Forsling|Aaron Ekblad|Seth Jones|Niko Mikkola|Sergei Bobrovsky",
  "Nikita Kucherov|Brayden Point|Jake Guentzel|Brandon Hagel|Anthony Cirelli|Nick Paul|Victor Hedman|Ryan McDonagh|Erik Černák|J.J. Moser|Andrei Vasilevskiy",
].map((s) => s.split("|"));
const gameViews = {
  Scoring: scoring,
  "Team Stats": comparison,
  "Box Score": box,
  "Game Flow": flow,
  "Shot Map": shotMap,
  Lines: lines,
};
const views = Object.keys(gameViews);
const clock = (seconds) =>
  Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
const sumXg = (shots) => shots.reduce((s, e) => s + e.weight, 0) / 100;
function fixture(g) {
  const sides = [teams[g.away], teams[g.home]];
  const shots = sides
    .flatMap((t, i) => {
      const goals = i ? g.h : g.a;
      const count = 26 + ((t.id * 3 + g.day * 5 + g.index) % 11);
      const total = Math.round(100 * Number(i ? g.xh : g.xa));
      const weights = Array.from(
        { length: count },
        (_, k) => 2 + ((k * 7 + t.id) % 17),
      );
      const scale = total / weights.reduce((a, b) => a + b, 0);
      const values = weights.map((w) => Math.floor(w * scale));
      const remaining = total - values.reduce((a, b) => a + b, 0);
      for (let k = 0; k < remaining; k++) values[k]++;
      const goalSlots = Array.from({ length: goals }, (_, k) =>
        Math.floor(((k + (i ? 0.55 : 0.32)) * count) / goals),
      );
      return values.map((weight, k) => {
        const n = goalSlots.indexOf(k),
          goal = n >= 0;
        const shooter = goal ? [1, 3, 0, 2, 6][n] : k % 10;
        const time = Math.floor((3600 * (k + 0.2 + i * 0.4)) / count);
        return {
          time,
          period: 1 + Math.floor(time / 1200),
          side: i,
          weight,
          goal,
          shooter,
          assists: goal ? [(shooter + 9) % 10, (shooter + 5) % 10] : [],
          type: n === 0 && !i ? "PP" : "EV",
          // Separate numbered goal targets even on narrow rinks.
          x: goal
            ? [52, 97, 68, 119, 45][n]
            : Math.min(
                182,
                Math.max(25, 133 - weight * 5 + ((k * 31) % 85) - 36),
              ),
          y: goal
            ? [94, 49, 139, 105, 45][n]
            : 20 + ((k * 47 + t.id * 11) % 150),
        };
      });
    })
    .sort((a, b) => a.time - b.time);
  const totals = [0, 0];
  for (const s of shots)
    if (s.goal) {
      totals[s.side]++;
      s.score = totals.join("–");
    }
  return {
    g,
    sides,
    bySide: sides.map((_, i) => shots.filter((s) => s.side === i)),
    goals: shots.filter((s) => s.goal),
  };
}
let match;
function openMatch(g) {
  match = {
    ...fixture(g),
    view: "Scoring",
    side: 0,
    kind: "Skaters",
    flow: "Cumulative",
    unit: "Forwards",
    minimum: "All",
    sort: "pts",
    dir: -1,
    source: page,
    scroll: window.scrollY,
  };
  page = "Game";
}
function logo(t) {
  return `<span class="crest" aria-hidden="true"><span>${t.code}</span><img alt="" referrerpolicy="no-referrer" src="https://assets.nhle.com/logos/nhl/svg/${t.code}_light.svg" onerror="this.remove()" onload="this.previousElementSibling.hidden=true"></span>`;
}
function scoring() {
  const { sides, goals } = match;
  return [1, 2, 3]
    .map((p) => {
      const events = goals.filter((e) => e.period === p);
      return `<section class="period"><h2>${["First", "Second", "Third"][p - 1]} period</h2>${
        events
          .map((e) => {
            const t = sides[e.side],
              names = rosters[t.id];
            return `<div class="goal"><time>${clock(e.time % 1200)}</time>${logo(t)}<div><b>${names[e.shooter]}</b> ${e.type === "PP" ? '<small class="power">PP</small>' : ""}<small>${e.assists.map((a) => names[a]).join(" · ")}</small></div><strong>${e.score}</strong></div>`;
          })
          .join("") || '<p class="quiet">No goals</p>'
      }</section>`;
    })
    .join("");
}
function comparison() {
  const { sides, bySide, g } = match;
  const stats = [
    ["Goals", g.a, g.h],
    ["Shots on goal", ...bySide.map((s) => s.length)],
    ["Expected goals", g.xa, g.xh],
    ["Saves", bySide[1].length - g.h, bySide[0].length - g.a],
    ["Hits", 18 + g.index, 23 - g.index],
    ["Blocks", 13 + g.index, 16 + g.day],
    ["Faceoffs won", 29 - g.index, 24 + g.index],
  ];
  return `<div class="compare"><div class="pair"><b>${sides[0].code}</b><b>${sides[1].code}</b></div>${stats.map(([label, a, b]) => `<div class="pair"><strong>${a}</strong>${label}<strong>${b}</strong></div><div class="meter"><i style="flex:${a}"></i><i style="flex:${b}"></i></div>`).join("")}</div>`;
}
function sortTable(cols, rows) {
  const { sort, dir } = match;
  const keys = Object.keys(cols);
  const sorted = rows.sort(
    (a, b) =>
      dir *
      (sort === "name"
        ? a.name.localeCompare(b.name)
        : Number(a[sort]) - Number(b[sort])),
  );
  return `<div class="tablewrap"><table><thead><tr>${keys.map((k) => `<th ${sort === k ? 'aria-sort="' + (dir === 1 ? "ascending" : "descending") + '"' : ""}><button data-stat="${k}">${cols[k]}${sort === k ? (dir === 1 ? " ↑" : " ↓") : ""}</button></th>`).join("")}</tr></thead><tbody>${sorted.map((row) => `<tr>${keys.map((k) => `<td class="${sort === k ? "sorted" : ""}">${row[k]}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
}
function chooseTeam() {
  return tabs(
    "club",
    match.sides.map((t) => t.code),
    match.sides[match.side].code,
  );
}
function box() {
  const { side, sides, bySide, goals, kind } = match;
  const names = rosters[sides[side].id],
    against = bySide[1 - side],
    ga = against.filter((e) => e.goal).length;
  const controls = `<div class="choices">${chooseTeam()}${tabs("kind", ["Skaters", "Goalies"], kind)}</div>`;
  if (kind === "Goalies")
    return (
      controls +
      sortTable(
        {
          name: "Goalie",
          sv: "SV",
          ga: "GA",
          pct: "SV%",
          xga: "xGA",
          gsax: "GSAx",
        },
        [
          {
            name: names[10],
            sv: against.length - ga,
            ga,
            pct: (1 - ga / against.length).toFixed(3),
            xga: sumXg(against).toFixed(2),
            gsax: (sumXg(against) - ga).toFixed(2),
          },
        ],
      )
    );
  return (
    controls +
    sortTable(
      {
        name: "Skater",
        g: "G",
        a: "A",
        pts: "PTS",
        s: "S",
        ixg: "ixG",
        toi: "TOI (min)",
      },
      names.slice(0, 10).map((name, k) => {
        const attempts = bySide[side].filter((e) => e.shooter === k);
        const g = attempts.filter((e) => e.goal).length,
          a = goals.filter(
            (e) => e.side === side && e.assists.includes(k),
          ).length;
        return {
          name,
          g,
          a,
          pts: g + a,
          s: attempts.length,
          ixg: sumXg(attempts).toFixed(2),
          toi: [21, 20, 18, 17, 15, 14, 25, 24, 19, 18][k],
        };
      }),
    )
  );
}
function lines() {
  const { side, sides, unit, minimum, bySide } = match;
  const names = rosters[sides[side].id];
  const groups =
    unit === "Forwards"
      ? [
          [0, 1, 2],
          [3, 4, 5],
          [0, 4, 5],
        ]
      : [
          [6, 7],
          [8, 9],
          [6, 9],
        ];
  const controls = `<div class="choices">${chooseTeam()}${tabs("unit", ["Forwards", "Defence"], unit)}<div class="min-time">Minimum ice time ${tabs("minimum", ["All", "5 min", "10 min"], minimum)}</div></div>`;
  const rows = groups
    .map((ids, i) => ({
      name: ids.map((id) => names[id].split(" ").at(-1)).join(" · "),
      toi: [14, 9, 3][i],
      sf: [9, 5, 2][i],
      sa: [5, 6, 2][i],
      share: [61, 46, 51][i],
    }))
    .filter((r) => r.toi >= (parseInt(minimum) || 0));
  return (
    controls +
    sortTable(
      { name: "5-on-5 unit", toi: "Min", sf: "SF", sa: "SA", share: "xG%" },
      rows,
    )
  );
}
function intervalXg(list, end) {
  const start =
    match.flow === "Cumulative"
      ? 0
      : Math.max(end - 300, Math.floor((end - 1) / 1200) * 1200);
  return sumXg(list.filter((e) => e.time >= start && e.time < end));
}
function flow() {
  const { bySide, sides, flow } = match;
  const series = bySide.map((list) =>
    Array.from({ length: 121 }, (_, k) => intervalXg(list, k * 30)),
  );
  const max = Math.ceil(Math.max(...series.flat()) * 2) / 2;
  return `<div class="plot">${tabs("flow", ["Cumulative", "5-minute pressure"], flow)}<h2>Expected goals</h2><svg role="img" aria-label="Expected goals by minute for ${sides.map((t) => t.code).join(" and ")}" viewBox="0 0 340 190">${[0, 1, 2].map((k) => `<path class="guide" d="M34 ${158 - k * 68}H324"/><text x="1" y="${162 - k * 68}">${((max * k) / 2).toFixed(2)}</text>`).join("")}${[0, 1, 2, 3].map((k) => `<path class="guide" d="M${34 + k * 96} 22V158"/><text x="${28 + k * 96}" y="178">${20 * k}′</text>`).join("")}${series.map((values, i) => `<polyline class="trace side${i}" points="${values.map((v, k) => `${34 + k * 2.4},${158 - (v / max) * 136}`).join(" ")}"/>`).join("")}<path id="cursor" d="M322 22V158"/></svg><input aria-label="Elapsed game time" type="range" min="0" max="120" value="120"><output></output></div>`;
}
function updateFlow(k) {
  const end = k * 30;
  $("#cursor").setAttribute("d", `M${34 + k * 2.4} 22V158`);
  $("output").innerHTML =
    `<b>${clock(end)}</b>` +
    match.bySide
      .map(
        (list, i) =>
          `<span class="side${i}">${match.sides[i].code} ${intervalXg(list, end).toFixed(2)}</span>`,
      )
      .join("");
}
function shotMap() {
  return `<p class="quiet">Shots on goal · Larger circles indicate higher xG. Select a numbered goal for details.</p><div class="rinks">${match.bySide.map((list, i) => `<section><h2>${match.sides[i].code} · ${list.length} shots</h2><div class="rink"><svg viewBox="0 0 210 192" aria-label="${match.sides[i].code} shot locations" role="img"><path d="M20 0H190V192H20Q1 192 1 156V36Q1 0 20 0Z" class="ice"/><path d="M20 2V190M10 86H20V106H10Z M160 1V191" class="guide"/><circle cx="67" cy="48" r="32" class="guide"/><circle cx="67" cy="144" r="32" class="guide"/>${list.map((e) => `<circle cx="${e.x}" cy="${e.y}" r="${3 + e.weight * 0.4}" class="spot side${i}"/>`).join("")}</svg>${match.goals.map((e, k) => (e.side !== i ? "" : `<button aria-label="Goal ${k + 1}, ${rosters[match.sides[i].id][e.shooter]}" data-goal="${k}" style="left:${(e.x / 210) * 100}%;top:${(e.y / 192) * 100}%">${k + 1}</button>`)).join("")}</div></section>`).join("")}</div>`;
}
function gamePage() {
  const { sides, g, view, bySide } = match;
  return `<div class="match"><div class="pair"><button class="accent" data-return>‹ ${match.source === "Team" ? "Team schedule" : "Games"}</button><small>Dec ${10 + g.day} · Regular season</small></div><section class="board panel"><h1>Final</h1>${sides.map((t, i) => `<button data-team="${t.id}">${logo(t)}<span>${t.name}<small>${i ? "Home" : "Away"} · ${bySide[i].length} shots</small></span><strong>${i ? g.h : g.a}</strong></button>`).join("")}</section><div class="sections">${tabs("section", views, view)}</div><section class="panel content" aria-label="${view}">${gameViews[view]()}</section></div>`;
}
function matchClick(d) {
  if (d.goal) {
    const e = match.goals[d.goal],
      t = match.sides[e.side];
    details(
      rosters[t.id][e.shooter],
      `<p>${t.code} · P${e.period} · ${clock(e.time % 1200)} · ${e.type}</p><p>Score ${e.score} · ${(e.weight / 100).toFixed(2)} xG</p>`,
    );
    return true;
  }
  if (d.return !== undefined) {
    page = match.source;
    render();
    window.scrollTo(0, match.scroll);
    main
      .querySelector(`[data-game="${match.g.day}-${match.g.index}"]`)
      ?.focus({ preventScroll: true });
    return true;
  }
  if (d.section) match.view = d.section;
  else if (d.club) match.side = match.sides.findIndex((t) => t.code === d.club);
  else if (d.stat) {
    match.dir = match.sort === d.stat ? -match.dir : d.stat === "name" ? 1 : -1;
    match.sort = d.stat;
  } else if (d.kind) match.kind = d.kind;
  else if (d.flow) match.flow = d.flow;
  else if (d.unit) match.unit = d.unit;
  else if (d.minimum) match.minimum = d.minimum;
  else return false;
  if (d.section || d.kind) {
    match.sort =
      match.view === "Lines" ? "toi" : match.kind === "Goalies" ? "sv" : "pts";
    match.dir = -1;
  }
  const scroll = $(".content .tablewrap")?.scrollLeft;
  render();
  if (d.stat && scroll) $(".content .tablewrap").scrollLeft = scroll;
  const key = Object.keys(d)[0];
  main
    .querySelector(`[data-${key}="${d[key]}"]`)
    ?.focus({ preventScroll: true });
  return true;
}
document.addEventListener("input", (e) => {
  if (e.target.matches(".plot input")) updateFlow(Number(e.target.value));
});
