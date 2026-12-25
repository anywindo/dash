import test from "node:test";
import assert from "node:assert/strict";
import {
  isBlockedIpAddress,
  validatePublicWebhookUrl,
} from "../src/lib/safeWebhookUrl.ts";

test("isBlockedIpAddress rejects private, loopback and metadata ranges", () => {
  for (const ip of [
    "127.0.0.1",
    "10.1.2.3",
    "172.20.0.1",
    "192.168.1.1",
    "169.254.169.254",
    "100.64.0.1",
    "0.0.0.0",
    "::",
    "::1",
    "fe80::1",
    "fd00::1",
    "::ffff:127.0.0.1",
    "::ffff:10.0.0.1",
    "64:ff9b::a00:1",
  ]) {
    assert.equal(isBlockedIpAddress(ip), true, ip);
  }
});

test("isBlockedIpAddress allows public addresses", () => {
  for (const ip of ["8.8.8.8", "1.1.1.1", "::ffff:8.8.8.8", "2606:4700::1111"]) {
    assert.equal(isBlockedIpAddress(ip), false, ip);
  }
});

test("validatePublicWebhookUrl rejects unsafe URLs without DNS lookups", async () => {
  for (const url of [
    "http://example.com/hook",
    "https://localhost/hook",
    "https://127.0.0.1/hook",
    "https://[::1]/hook",
    "https://169.254.169.254/latest/meta-data",
    "https://user:pass@example.com/hook",
    "https://example.com:8080/hook",
    "not a url",
  ]) {
    const result = await validatePublicWebhookUrl(url);
    assert.equal(result.ok, false, url);
  }
});

test("validatePublicWebhookUrl accepts a public IP literal", async () => {
  const result = await validatePublicWebhookUrl("https://1.1.1.1/hook");
  assert.equal(result.ok, true);
});
