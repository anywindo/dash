import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  computeMidtransSignature,
  decryptServerKey,
  encryptServerKey,
  maskServerKeyHint,
  verifyMidtransSignature,
} from "../src/lib/crypto.ts";
import { mapMidtransStatus } from "../src/lib/midtrans.ts";

const TEST_MASTER_KEY = crypto.randomBytes(32).toString("base64");

test("AES-256-GCM encryptServerKey & decryptServerKey round-trip", () => {
  const original = "SB-Mid-server-ExampleKey1234";
  const enc1 = encryptServerKey(original, TEST_MASTER_KEY);
  const enc2 = encryptServerKey(original, TEST_MASTER_KEY);

  assert.notEqual(enc1.iv, enc2.iv, "Each encryption must use a unique IV");
  assert.notEqual(enc1.encrypted, enc2.encrypted);
  assert.equal(enc1.hint, "••••1234");
  assert.equal(maskServerKeyHint("1234"), "••••");

  const decrypted = decryptServerKey(
    enc1.encrypted,
    enc1.iv,
    TEST_MASTER_KEY
  );
  assert.equal(decrypted, original);
});

test("decryptServerKey rejects tampered ciphertext or wrong master key", () => {
  const enc = encryptServerKey("Mid-server-Secret9999", TEST_MASTER_KEY);
  const [cipherB64, tagB64] = enc.encrypted.split(".");
  const flipped =
    (cipherB64[0] === "A" ? "B" : "A") + cipherB64.slice(1) + "." + tagB64;

  assert.throws(() => decryptServerKey(flipped, enc.iv, TEST_MASTER_KEY));

  const wrongKey = crypto.randomBytes(32).toString("base64");
  assert.throws(() => decryptServerKey(enc.encrypted, enc.iv, wrongKey));
});

test("verifyMidtransSignature validates SHA-512 with raw gross_amount", () => {
  const orderId = "IB-ABC123-1735000000-DEAD";
  const statusCode = "200";
  const grossAmountRaw = "25000.00";
  const serverKey = "SB-Mid-server-TestSecretKey";

  const signatureKey = computeMidtransSignature(
    orderId,
    statusCode,
    grossAmountRaw,
    serverKey
  );

  assert.equal(
    verifyMidtransSignature({
      orderId,
      statusCode,
      grossAmountRaw,
      serverKey,
      signatureKey,
    }),
    true
  );

  assert.equal(
    verifyMidtransSignature({
      orderId,
      statusCode,
      grossAmountRaw: "25000",
      serverKey,
      signatureKey,
    }),
    false
  );

  assert.equal(
    verifyMidtransSignature({
      orderId,
      statusCode,
      grossAmountRaw,
      serverKey,
      signatureKey: "0".repeat(128),
    }),
    false
  );
});

test("mapMidtransStatus maps Midtrans statuses accurately", () => {
  assert.equal(mapMidtransStatus("settlement", "accept"), "paid");
  assert.equal(mapMidtransStatus("capture", "accept"), "paid");
  assert.equal(mapMidtransStatus("capture", "challenge"), "pending");
  assert.equal(mapMidtransStatus("capture", "deny"), "failed");
  assert.equal(mapMidtransStatus("pending", null), "pending");
  assert.equal(mapMidtransStatus("expire", null), "expired");
  assert.equal(mapMidtransStatus("cancel", null), "cancelled");
  assert.equal(mapMidtransStatus("deny", null), "failed");
});
