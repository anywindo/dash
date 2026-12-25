import test from "node:test";
import assert from "node:assert/strict";
import { validateMidtransServerKey } from "../src/lib/midtrans.ts";
import { checkRateLimit } from "../src/lib/rateLimit.ts";

test("validateMidtransServerKey enforces prefix and rejects client keys", () => {
  assert.equal(
    validateMidtransServerKey("SB-Mid-server-ExampleKey1234", "sandbox"),
    null
  );
  assert.equal(
    validateMidtransServerKey("Mid-server-ProdKey123456", "production"),
    null
  );

  assert.ok(
    validateMidtransServerKey("Mid-server-ProdKey123456", "sandbox")
  );
  assert.ok(
    validateMidtransServerKey("SB-Mid-server-ExampleKey1234", "production")
  );
  assert.ok(
    validateMidtransServerKey("SB-Mid-client-ExampleKey1234", "sandbox")
  );
  assert.ok(validateMidtransServerKey("short", "sandbox"));
  assert.ok(
    validateMidtransServerKey("SB-Mid-server-with space", "sandbox")
  );
});

test("checkRateLimit enforces sliding window limits and resets after windowMs", () => {
  const key = `test-bucket-${Date.now()}`;
  const t0 = 1_700_000_000_000;

  assert.equal(checkRateLimit(key, 2, 10_000, t0).allowed, true);
  assert.equal(checkRateLimit(key, 2, 10_000, t0 + 1000).allowed, true);

  const blocked = checkRateLimit(key, 2, 10_000, t0 + 2000);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.remaining, 0);
  assert.ok(blocked.retryAfterSeconds >= 1);

  const afterFirstExpires = checkRateLimit(key, 2, 10_000, t0 + 10_001);
  assert.equal(afterFirstExpires.allowed, true);
  assert.equal(afterFirstExpires.remaining, 0);

  const afterAllExpire = checkRateLimit(key, 2, 10_000, t0 + 20_002);
  assert.equal(afterAllExpire.allowed, true);
  assert.equal(afterAllExpire.remaining, 1);
});
