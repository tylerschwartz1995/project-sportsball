import { expect, it, vi } from "vitest";
import { connectionOptions, webPoolMax } from "./connection-options";

it("keeps web concurrency bounded without changing the auth pool", () => {
  try {
    for (const value of ["", "-1", "2.1", "200", "NaN"]) {
      vi.stubEnv("SPORTSBALL_WEB_POOL_MAX", value);
      expect(webPoolMax(2)).toBe(2);
    }
    vi.stubEnv("SPORTSBALL_WEB_POOL_MAX", "3");
    expect(webPoolMax(2)).toBe(3);
    expect(connectionOptions("postgresql://sportsball_web:p@pool.neon.tech/sportsball", true).max).toBe(2);
  } finally {
    vi.unstubAllEnvs();
  }
});

it("enforces verified TLS on Neon even with disabling URI options", () => {
  const result = connectionOptions("postgresql://sportsball_web:p@ep-test-pooler.us-west-2.aws.neon.tech/sportsball?sslmode=disable&sslrootcert=bad", true);
  expect(result.ssl).toEqual({ rejectUnauthorized: true });
  expect(result.connectionString).not.toContain("sslmode");
  expect(result.connectionString).not.toContain("sslrootcert");
  expect(result.max).toBe(2);
});
it("rejects accidental local or non-Neon Vercel database credentials", () => {
  expect(() => connectionOptions("postgresql://u:p@localhost/sportsball", true)).toThrow();
  expect(() => connectionOptions("postgresql://ep-test.neon.tech/sportsball", true)).toThrow();
});
it("preserves local development without requiring TLS", () => {
  expect(connectionOptions("postgresql://u:p@localhost/sportsball", false).ssl).toBeUndefined();
});
