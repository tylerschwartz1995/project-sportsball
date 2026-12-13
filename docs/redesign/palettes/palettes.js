// Only the review harness applies these overrides. Keep the live app's baseline untouched.
const palettes = {
  current: { name: "Current", note: { dark: "Navy surfaces · periwinkle accents", light: "Cool grey · royal blue" } },
  graphite: {
    name: "Graphite", note: { dark: "Neutral grey · clear blue", light: "Cool white · blue" },
    dark: {
      background: "#111214", surface: "#1b1d20", raised: "#26292e", subtle: "#22252a",
      foreground: "#f5f6f8", soft: "#d2d6dd", muted: "#aeb5bf", border: "#35393f",
      strong: "#515962", control: "#79828f", masthead: "#191c21", selection: "#203955",
      accent: "#8ac4ff", secondary: "#ffc184", axis: "#8995a2",
    },
    light: {
      background: "#f4f5f6", surface: "#ffffff", raised: "#eef0f3", subtle: "#f6f7f9",
      foreground: "#151921", soft: "#303945", muted: "#525e6c", border: "#d4d9e1",
      strong: "#b3bdca", control: "#77808d", masthead: "#202731", selection: "#e0efff",
      accent: "#0054ad", secondary: "#a64c0b", axis: "#687483",
    },
  },
  spruce: {
    name: "Spruce", note: { dark: "Deep green · mint", light: "Pale mint · evergreen" },
    dark: {
      background: "#091615", surface: "#102321", raised: "#1a3330", subtle: "#162d2a",
      foreground: "#effaf6", soft: "#cae1db", muted: "#aac6be", border: "#2a4641",
      strong: "#486862", control: "#70968e", masthead: "#0d2c28", selection: "#17443b",
      accent: "#77e9c7", secondary: "#d1aeff", axis: "#80a69e",
    },
    light: {
      background: "#eff6f3", surface: "#ffffff", raised: "#e7f1ed", subtle: "#f3f9f6",
      foreground: "#102823", soft: "#2d4843", muted: "#48635e", border: "#cfdfd9",
      strong: "#acc8be", control: "#66857c", masthead: "#103b34", selection: "#d4f4e9",
      accent: "#00624e", secondary: "#7041ac", axis: "#5e7d74",
    },
  },
  ink: {
    name: "Ink", note: { dark: "Near-black · amber", light: "Ivory · warm brown" },
    dark: {
      background: "#080808", surface: "#151514", raised: "#23231f", subtle: "#1e1e1a",
      foreground: "#faf8f1", soft: "#dfdcd2", muted: "#b6b3a9", border: "#35342e",
      strong: "#555349", control: "#888679", masthead: "#131311", selection: "#403115",
      accent: "#ffd06a", secondary: "#87cfff", axis: "#989588",
    },
    light: {
      background: "#f7f5ef", surface: "#fffefb", raised: "#f1eee6", subtle: "#faf8f3",
      foreground: "#241f17", soft: "#443d33", muted: "#625b50", border: "#dfdacf",
      strong: "#c5bdaf", control: "#847864", masthead: "#29261f", selection: "#ffebc2",
      accent: "#814500", secondary: "#155aa0", axis: "#766e63",
    },
  },
};

const screens = {
  games: ["Games", "/games?season=20252026&date=2025-10-07"],
  standings: ["Standings", "/standings?season=20252026"],
  players: ["Players", "/players?season=20252026"],
  profile: ["Player profile", "/players/8478402?season=20242025"],
  flow: ["Game Flow", "/games/2025020001?view=game-flow"],
  shots: ["Shot Map", "/games/2025020001?view=shot-map"],
};

function tokens(id, mode) {
  if (id === "current") return {};
  const c = palettes[id][mode];
  return {
    background: c.background, surface: c.surface, "surface-raised": c.raised, "surface-subtle": c.subtle,
    foreground: c.foreground, "foreground-soft": c.soft, muted: c.muted, border: c.border,
    "border-strong": c.strong, "control-border": c.control, masthead: c.masthead,
    selection: c.selection, accent: c.accent, "accent-secondary": c.secondary,
    "on-accent": mode === "dark" ? c.background : "#ffffff",
    "chart-grid": c.border, "chart-label": c.muted, "chart-axis": c.axis, "chart-reference": c.muted,
    "chart-series-7": c.secondary,
    ...(mode === "light" ? { positive: "#096745", negative: "#a42d46" } : {}),
  };
}
if (typeof module !== "undefined") module.exports = { palettes, screens, tokens };
