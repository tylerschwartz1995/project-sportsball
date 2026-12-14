import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { request } from "@playwright/test";
import { withServer } from "./server.mjs";

// The normal navigation suite uses a stub identity service. This control goes
// through Better Auth and PostgreSQL as well, without mixing the two samples.
export async function verifySessionReuse(pause = false) {
  const checks = [];
  await withServer(2, row => {
    if (row.event === "session-check") checks.push(row);
  }, async origin => {
    const client = await request.newContext({ baseURL: origin, extraHTTPHeaders: { origin }, maxRedirects: 0 });
    try {
      const login = await client.post("/api/passkey/email-code", {
        data: { email: "one@example.com", otp: "123456" },
      });
      assert.equal(login.status(), 200);
      for (const step of ["First", "Repeat", ...(pause ? ["After pause"] : [])]) {
        if (step === "After pause") await delay(35_000);
        const page = await client.get("/games?season=20252026&date=2025-10-10");
        assert.equal(page.status(), 200);
        assert.match(page.headers()["server-timing"], /session;dur=/);
        // Log delivery uses a different stream from the HTTP response.
        for (let i = 0; i < 50 && !checks.length; i++) await delay(20);
        assert.equal(checks.length, 1);
        const check = checks.shift();
        assert.equal(check.route, "games/directory");
        assert.equal(check.checkouts, 1, "Every request needs a live database check");
        assert.equal(check.newConnections, step === "First" ? 1 : 0);
        if (step === "After pause") assert.equal(check.activity, "pause");
        assert.ok(Number.isFinite(check.poolWaitMs) && Number.isFinite(check.heldMs));
        console.log(`${step} session · ${check.durationMs} ms · ${check.poolWaitMs} ms wait · ${check.heldMs} ms held`);
      }
      assert.equal((await client.post("/api/passkey/sign-out", { data: {} })).status(), 200);
      assert.equal((await client.get("/api/seasons")).status(), 401);
    } finally {
      await client.dispose();
    }
  }, { passkeys: true });
}

// Opt in to a real reading pause locally. CI checks reuse without the delay.
if (import.meta.main) await verifySessionReuse(true);
