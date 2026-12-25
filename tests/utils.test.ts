import test from "node:test";
import assert from "node:assert/strict";
import { isDeviceOnline } from "../src/lib/utils.ts";

test("isDeviceOnline handles null, valid window, clock skew, and stale timestamps", () => {
  const nowMs = Date.UTC(2026, 11, 25, 3, 0, 0);

  assert.equal(isDeviceOnline(null, 120_000, nowMs), false);

  // Within 120s threshold
  const thirtySecondsAgo = new Date(nowMs - 30_000).toISOString();
  assert.equal(isDeviceOnline(thirtySecondsAgo, 120_000, nowMs), true);

  // Tolerates up to 30s negative clock skew (browser clock behind server clock)
  const fifteenSecondsAhead = new Date(nowMs + 15_000).toISOString();
  assert.equal(isDeviceOnline(fifteenSecondsAhead, 120_000, nowMs), true);

  // Rejects far-future timestamps (> 30s ahead)
  const fortyFiveSecondsAhead = new Date(nowMs + 45_000).toISOString();
  assert.equal(isDeviceOnline(fortyFiveSecondsAhead, 120_000, nowMs), false);

  // Rejects stale heartbeats (> 120s old)
  const threeMinutesAgo = new Date(nowMs - 180_000).toISOString();
  assert.equal(isDeviceOnline(threeMinutesAgo, 120_000, nowMs), false);
});
