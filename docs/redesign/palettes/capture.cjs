const { chromium, expect } = require("../../../apps/web/node_modules/@playwright/test");
const { palettes, screens, tokens } = require("./palettes.js");
const { mkdirSync } = require("node:fs");
const { join } = require("node:path");

async function capture() {
  const dest = join(__dirname, "captures");
  mkdirSync(dest, { recursive: true });
  const browser = await chromium.launch();
  try {
    for (const [device, width, height] of [["desktop", 1280, 900], ["phone", 390, 844]]) {
      const page = await browser.newPage({
        baseURL: process.env.REVIEW_URL || "http://127.0.0.1:3195",
        viewport: { width, height }, timezoneId: "America/Toronto",
      });
      page.setDefaultTimeout(12000);
      for (const [key, [, url]] of Object.entries(screens)) {
        await page.goto(url, { waitUntil: "networkidle" });
        await expect(page.locator(".site-header")).toBeVisible();
        if (key === "flow" || key === "shots") {
          await expect(page.locator(key === "flow" ? ".flow-time" : ".shot-location").first()).toBeVisible();
          await page.locator('[aria-label="Game views"]').evaluate(nav => window.scrollBy({top: nav.getBoundingClientRect().top - 70, behavior: "instant"}));
        }
        if (key === "standings") {
          await expect(page.locator("tbody tr").first()).toBeVisible();
        }
        await page.addStyleTag({ content: "html{scroll-behavior:auto!important} *,*::before,*::after{transition:none!important}" });
        for (const mode of ["dark", "light"]) {
          if (await page.locator("html").getAttribute("data-theme") !== mode) {
            await page.locator(".theme-toggle:visible").first().click();
            await page.mouse.move(0, 0);
          }
          if (key === "standings") {
            // Show keyboard focus and a separate hovered row.
            await page.keyboard.press("Tab");
            await page.locator(".theme-toggle:visible").first().focus();
            await page.locator("tbody tr").nth(1).hover();
          }
          for (const id of Object.keys(palettes)) {
            const vars = tokens(id, mode);
            const sheet = await page.addStyleTag({ content: "html:root[data-theme]{" +
              Object.entries(vars).map(([k, v]) => `--${k}:${v};`).join("") + "}" });
            await page.evaluate(() => document.fonts.ready);
            await expect(page.locator("html")).toHaveAttribute("data-theme", mode);
            const widthUsed = await page.evaluate(() => document.documentElement.scrollWidth);
            if (widthUsed > width) throw new Error(`Overflow: ${device} ${key}`);
            await page.screenshot({ path: join(dest, `${key}-${device}-${mode}-${id}.jpg`), quality: 94 });
            await sheet.evaluate(el => el.remove());
          }
        }
        console.log(device, key);
      }
      await page.close();
    }
  } finally { await browser.close(); }
}
capture().catch(error => { console.error(error); process.exitCode = 1; });
