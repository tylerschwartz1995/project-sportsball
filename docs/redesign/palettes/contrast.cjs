const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { palettes, tokens } = require("./palettes.js");

function luminance(hex) {
  const [r,g,b] = hex.slice(1).match(/../g).map(pair => {
    const v = parseInt(pair, 16) / 255;
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126*r + 0.7152*g + 0.0722*b;
}
function ratio(a,b) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x,y) + 0.05) / (Math.min(x,y) + 0.05);
}

const css = readFileSync(join(__dirname, "../../../apps/web/src/styles/tokens.css"), "utf8");
const [light, dark] = css.split('html[data-theme="dark"] {');
function colours(block) {
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[\da-f]{6});/gi)].map(m => [m[1],m[2]]));
}

for (const mode of ["dark", "light"]) {
  const base = { ...colours(light), ...(mode === "dark" ? colours(dark) : {}) };
  for (const id of Object.keys(palettes)) {
    const c = { ...base, ...tokens(id, mode) };
    const checks = [
      ["on-accent", "accent"], ["on-masthead", "masthead"], ["accent", "selection"],
      ["chart-label", "surface"], ["chart-axis", "surface", 3],
      ["chart-series-7", "surface", 3], ["accent-secondary", "surface", 3],
    ];
    for (const bg of ["background","surface","surface-raised","surface-subtle"]) {
      for (const fg of ["foreground","foreground-soft","muted","accent"]) checks.push([fg,bg]);
      checks.push(["control-border",bg,3]);
    }
    const failures = [];
    for (const [fg,bg,min=4.5] of checks) {
      const score = ratio(c[fg],c[bg]);
      if (score < min) failures.push(`${fg}/${bg} ${score.toFixed(2)}`);
    }
    console.log(mode, id, checks.length, failures);
    if (id !== "current" && failures.length) process.exitCode = 1;
  }
}
