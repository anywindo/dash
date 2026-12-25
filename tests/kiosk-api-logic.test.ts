import test from "node:test";
import assert from "node:assert/strict";
import {
  COMMAND_TTL_MS,
  getStaleCommandCutoffIso,
  resolveHeartbeatPaperCapacity,
  resolveHeartbeatPrintCount,
  wasEditedSinceLastHeartbeat,
} from "../src/lib/deviceSync.ts";
import { resolveQrisChargeAmount } from "../src/lib/pricing.ts";

test("wasEditedSinceLastHeartbeat detects dashboard edits made after last heartbeat", () => {
  assert.equal(
    wasEditedSinceLastHeartbeat(null, "2026-12-25T03:00:00.000Z"),
    false
  );
  assert.equal(
    wasEditedSinceLastHeartbeat(
      "2026-12-25T03:00:00.000Z",
      "2026-12-25T03:00:00.500Z"
    ),
    false
  );
  assert.equal(
    wasEditedSinceLastHeartbeat(
      "2026-12-25T03:00:00.000Z",
      "2026-12-25T03:00:05.000Z"
    ),
    true
  );
});

test("resolveHeartbeatPrintCount protects dashboard reset from stale heartbeat", () => {
  // Normal increment when not edited on dashboard
  assert.equal(
    resolveHeartbeatPrintCount({
      currentPrintCount: 10,
      incomingPrintCount: 12,
      editedSinceLastHeartbeat: false,
    }),
    12
  );

  // Dashboard reset print_count to 0 after last heartbeat -> ignore stale >0
  assert.equal(
    resolveHeartbeatPrintCount({
      currentPrintCount: 0,
      incomingPrintCount: 42,
      editedSinceLastHeartbeat: true,
    }),
    undefined
  );

  // Reject invalid values
  assert.equal(
    resolveHeartbeatPrintCount({
      currentPrintCount: 0,
      incomingPrintCount: -1,
      editedSinceLastHeartbeat: false,
    }),
    undefined
  );
});

test("resolveHeartbeatPaperCapacity protects dashboard edit from stale heartbeat", () => {
  assert.equal(
    resolveHeartbeatPaperCapacity({
      currentPaperCapacity: 300,
      incomingPaperCapacity: 200,
      editedSinceLastHeartbeat: true,
    }),
    undefined
  );

  assert.equal(
    resolveHeartbeatPaperCapacity({
      currentPaperCapacity: 200,
      incomingPaperCapacity: 300,
      editedSinceLastHeartbeat: false,
    }),
    300
  );
});

test("getStaleCommandCutoffIso returns exact TTL offset", () => {
  const nowMs = Date.UTC(2026, 11, 25, 3, 20, 0);
  const cutoff = getStaleCommandCutoffIso(nowMs);
  assert.equal(new Date(cutoff).getTime(), nowMs - COMMAND_TTL_MS);
});

test("resolveQrisChargeAmount enforces tenant pricing and validates reprint fallback", () => {
  // Session always uses tenant default_price_idr
  assert.deepEqual(
    resolveQrisChargeAmount({
      transactionType: "session",
      defaultPriceIdr: 25000,
      tenantReprintPriceIdr: 10000,
      requestedAmountIdr: 1000,
    }),
    { ok: true, amountIdr: 25000 }
  );

  // Reprint enforces tenantReprintPriceIdr when configured
  assert.deepEqual(
    resolveQrisChargeAmount({
      transactionType: "reprint",
      defaultPriceIdr: 25000,
      tenantReprintPriceIdr: 10000,
      requestedAmountIdr: 1500,
    }),
    { ok: true, amountIdr: 10000 }
  );

  // Reprint falls back to requestedAmountIdr when tenantReprintPriceIdr is null
  assert.deepEqual(
    resolveQrisChargeAmount({
      transactionType: "reprint",
      defaultPriceIdr: 25000,
      tenantReprintPriceIdr: null,
      requestedAmountIdr: 15000,
    }),
    { ok: true, amountIdr: 15000 }
  );

  // Reject invalid reprint amounts
  assert.equal(
    resolveQrisChargeAmount({
      transactionType: "reprint",
      defaultPriceIdr: 25000,
      tenantReprintPriceIdr: null,
      requestedAmountIdr: 500,
    }).ok,
    false
  );
  assert.equal(
    resolveQrisChargeAmount({
      transactionType: "reprint",
      defaultPriceIdr: 25000,
      tenantReprintPriceIdr: null,
      requestedAmountIdr: 1500.5,
    }).ok,
    false
  );
});
