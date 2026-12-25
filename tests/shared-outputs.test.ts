import test from "node:test";
import assert from "node:assert/strict";
import {
  filterValidSessionR2Keys,
  isValidSessionId,
  parseListObjectsV2ContentsXml,
  parseListObjectsV2Xml,
  validateSharedOutputPayload,
} from "../src/lib/r2.ts";

test("isValidSessionId accepts UUIDs/slugs and rejects traversal or invalid characters", () => {
  assert.equal(isValidSessionId("123e4567-e89b-12d3-a456-426614174000"), true);
  assert.equal(isValidSessionId("session_abc-123"), true);

  assert.equal(isValidSessionId(""), false);
  assert.equal(isValidSessionId("short"), false);
  assert.equal(isValidSessionId("../etc/passwd"), false);
  assert.equal(isValidSessionId("abc/def/ghi"), false);
  assert.equal(isValidSessionId("abc def 1234"), false);
});

test("filterValidSessionR2Keys scopes keys to session prefix and rejects traversal", () => {
  const sid = "123e4567-e89b-12d3-a456-426614174000";
  const result = filterValidSessionR2Keys(sid, [
    `sessions/${sid}/strip.png`,
    `sessions/${sid}/manifest.json`,
    `sessions/${sid}/strip.png`, // duplicate
    "sessions/other-session-id/strip.png",
    `sessions/${sid}/../secret.txt`,
    `sessions/${sid}/bad\\key.png`,
    `sessions/${sid}/`,
    123,
  ]);

  assert.deepEqual(result, [
    `sessions/${sid}/strip.png`,
    `sessions/${sid}/manifest.json`,
  ]);
});

test("parseListObjectsV2Xml extracts keys, unescapes entities, and parses truncation", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ListBucketResult>
  <IsTruncated>true</IsTruncated>
  <NextContinuationToken>tok&amp;123</NextContinuationToken>
  <Contents><Key>sessions/abc12345/strip.png</Key></Contents>
  <Contents><Key>sessions/abc12345/photo_1&amp;2.jpg</Key></Contents>
</ListBucketResult>`;

  const parsed = parseListObjectsV2Xml(xml);
  assert.equal(parsed.isTruncated, true);
  assert.equal(parsed.nextContinuationToken, "tok&123");
  assert.deepEqual(parsed.keys, [
    "sessions/abc12345/strip.png",
    "sessions/abc12345/photo_1&2.jpg",
  ]);
});

test("parseListObjectsV2ContentsXml extracts keys, sizes, and timestamps", () => {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ListBucketResult>
  <IsTruncated>false</IsTruncated>
  <Contents>
    <Key>sessions/abc12345/strip.png</Key>
    <Size>204800</Size>
    <LastModified>2026-12-25T20:00:00.000Z</LastModified>
  </Contents>
  <Contents>
    <Key>sessions/abc12345/manifest.json</Key>
    <Size>512</Size>
    <LastModified>2026-12-25T20:00:01.000Z</LastModified>
  </Contents>
</ListBucketResult>`;

  const parsed = parseListObjectsV2ContentsXml(xml);
  assert.equal(parsed.isTruncated, false);
  assert.deepEqual(parsed.objects, [
    {
      key: "sessions/abc12345/strip.png",
      size: 204800,
      lastModified: "2026-12-25T20:00:00.000Z",
    },
    {
      key: "sessions/abc12345/manifest.json",
      size: 512,
      lastModified: "2026-12-25T20:00:01.000Z",
    },
  ]);
});

test("validateSharedOutputPayload normalizes valid payloads and rejects invalid ones", () => {
  const sid = "123e4567-e89b-12d3-a456-426614174000";
  const valid = validateSharedOutputPayload({
    sessionId: sid,
    templateName: "  Classic 4-Cut  ",
    shareUrl: `https://ibooth.arwndoprtma.space/s/${sid}`,
    stripUrl: `https://cdn.arwndoprtma.space/sessions/${sid}/strip.png`,
    liveVideoUrl: "javascript:alert(1)", // should be stripped to null
    photoUrls: Array.from(
      { length: 20 },
      (_, i) => `https://cdn.arwndoprtma.space/sessions/${sid}/photo_${i + 1}.jpg`
    ),
    r2Keys: [
      `sessions/${sid}/strip.png`,
      "sessions/victim-session/strip.png",
    ],
    totalSizeBytes: 102400.6,
  });

  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.templateName, "Classic 4-Cut");
    assert.equal(valid.data.liveVideoUrl, null);
    assert.equal(valid.data.photoUrls.length, 16);
    assert.deepEqual(valid.data.r2Keys, [`sessions/${sid}/strip.png`]);
    assert.equal(valid.data.totalSizeBytes, 102401);
  }

  const badSession = validateSharedOutputPayload({
    sessionId: "bad/id",
    shareUrl: "https://ibooth.arwndoprtma.space/s/bad",
  });
  assert.equal(badSession.ok, false);

  const badUrl = validateSharedOutputPayload({
    sessionId: sid,
    shareUrl: "ftp://example.com/file",
  });
  assert.equal(badUrl.ok, false);
});
