// Install a portable snapshot of the local report tools. No logs or credentials
// enter the app bundle. It keeps working when the checkout changes branches.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import sharp from "sharp";
import { cliPackage } from "../refresh.mjs";

const { values: { scope, directory } } = parseArgs({ options: {
  scope: { type: "string" }, directory: { type: "string", default: join(homedir(), "Desktop") },
} });
if (process.platform !== "darwin") throw new Error("The native launcher requires macOS.");
if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(scope ?? "")) throw new Error("Pass --scope with the Vercel team slug.");
const root = fileURLToPath(new URL("../../", import.meta.url));
const title = "Sportsball Performance";
const destination = join(directory, title + ".app");
if (existsSync(destination)) throw new Error("Move the existing app out of the way before installing. Saved reports are separate.");
const temporary = mkdtempSync(join(directory, ".sportsball-build-"));
const bundle = join(temporary, title + ".app");
const contents = join(bundle, "Contents");
const resources = join(contents, "Resources");

try {
  // Cache the known CLI once. Refreshing later uses only the installed copy.
  execFileSync("npx", ["--yes", "--prefer-offline", cliPackage, "--version"], { cwd: temporary, stdio: "ignore" });
  mkdirSync(join(contents, "MacOS"), { recursive: true });
  for (const file of [
    "src/lib/performance-route-context.ts",
    ...["refresh.mjs", "records.mjs", "report.mjs", "dashboard.html", "dashboard.css", "dashboard.js"]
      .map(name => "performance/" + name),
  ]) {
    const output = join(resources, file);
    mkdirSync(dirname(output), { recursive: true });
    copyFileSync(join(root, file), output);
  }
  writeFileSync(join(contents, "Info.plist"), `<?xml version="1.0" encoding="UTF-8"?>
<plist version="1.0"><dict>
  <key>CFBundleName</key><string>${title}</string>
  <key>CFBundleIdentifier</key><string>local.sportsball.performance</string>
  <key>CFBundleExecutable</key><string>Launcher</string>
  <key>CFBundleIconFile</key><string>Sportsball.icns</string>
  <key>CFBundlePackageType</key><string>APPL</string>
  <key>CFBundleVersion</key><string>1</string>
  <key>SportsballScope</key><string>${scope}</string>
</dict></plist>`);
  const icons = join(temporary, "Sportsball.iconset");
  mkdirSync(icons);
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) {
      await sharp(join(root, "assets/app-icon.svg"), { density: 144 })
        .resize(size * scale).png()
        .toFile(join(icons, `icon_${size}x${size}${scale === 2 ? "@2x" : ""}.png`));
    }
  }
  execFileSync("/usr/bin/iconutil", ["-c", "icns", icons, "-o", join(resources, "Sportsball.icns")]);
  execFileSync("/usr/bin/xcrun", ["swiftc", "-parse-as-library", "-O", join(root, "performance/mac/Launcher.swift"),
    "-o", join(contents, "MacOS", "Launcher")], { stdio: "inherit" });
  execFileSync("/usr/bin/codesign", ["--force", "--sign", "-", bundle]);
  execFileSync("/usr/bin/codesign", ["--verify", "--strict", bundle]);
  renameSync(bundle, destination);
  console.log("Installed " + destination);
} finally {
  rmSync(temporary, { force: true, recursive: true });
}
