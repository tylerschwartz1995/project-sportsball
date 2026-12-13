const main = document.querySelector("main");
const dialog = document.querySelector("dialog");
const params = new URLSearchParams(location.hash.slice(1));
const state = {};
const groups = {
  mode: { dark: "Dark", light: "Light" },
  device: { desktop: "Desktop", phone: "Phone" },
  screen: Object.fromEntries(Object.entries(screens).map(([id, [name]]) => [id, name])),
};

function initial(key, choices, fallback) {
  const value = params.get(key);
  return value && Object.hasOwn(choices, value) ? value : fallback;
}
for (const [key, choices] of Object.entries(groups)) {
  state[key] = initial(key, choices, key === "screen" ? "standings" : Object.keys(choices)[0]);
  for (const [value, label] of Object.entries(choices)) {
    const button = document.createElement("button");
    button.textContent = label;
    button.value = value;
    button.onclick = () => { state[key] = value; render(); };
    document.getElementById(key).append(button);
  }
}

const sides = ["left", "right"];
for (const side of sides) {
  state[side] = initial(side, palettes, side === "left" ? "current" : "graphite");
  const panel = document.createElement("article");
  panel.innerHTML = '<div><select></select><span></span></div><button class="preview"><img></button>';
  const select = panel.querySelector("select");
  select.setAttribute("aria-label", side === "left" ? "First palette" : "Second palette");
  for (const [id, palette] of Object.entries(palettes)) select.add(new Option(palette.name, id));
  select.onchange = () => {
    const other = side === "left" ? "right" : "left";
    if (select.value === state[other]) state[other] = state[side];
    state[side] = select.value;
    render();
  };
  const img = panel.querySelector("img");
  img.onerror = () => { img.alt = "Preview unavailable. Run capture.cjs to generate the images."; };
  panel.querySelector("button").onclick = () => {
    if (!img.naturalWidth) return;
    dialog.querySelector("strong").textContent = img.alt;
    dialog.querySelector("img").src = img.src;
    dialog.showModal();
    dialog.querySelector(".zoom").scrollTo(0, 0);
  };
  main.append(panel);
}
dialog.querySelector("button").onclick = () => dialog.close();

function render() {
  const { mode, device, screen } = state;
  for (const key of Object.keys(groups)) {
    for (const button of document.querySelectorAll("#" + key + " button")) {
      button.setAttribute("aria-pressed", String(button.value === state[key]));
    }
  }
  main.className = device;
  sides.forEach((side, i) => {
    const panel = main.children[i];
    const id = state[side];
    panel.querySelector("select").value = id;
    panel.querySelector("span").textContent = palettes[id].note[mode];
    const img = panel.querySelector("img");
    img.alt = [palettes[id].name, screens[screen][0], mode, device].join(" · ");
    img.src = `captures/${screen}-${device}-${mode}-${id}.jpg`;
  });
  history.replaceState(null, "", "#" + new URLSearchParams(state));
}
if (state.left === state.right) state.right = state.left === "current" ? "graphite" : "current";
render();

window.addEventListener("hashchange", () => location.reload());
