import crypto from "node:crypto";

const EMPTY_SHA256 =
  "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855";

export interface R2Config {
  accountId: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  publicUrl: string | null;
}

export function getR2Config(): R2Config | null {
  const accountId = process.env.R2_ACCOUNT_ID?.trim() || "";
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim() || "";
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim() || "";
  const bucket = process.env.R2_BUCKET_NAME?.trim() || "ibooth";
  const publicUrl =
    process.env.R2_PUBLIC_URL?.trim().replace(/\/+$/, "") || null;

  if (!accountId || !accessKeyId || !secretAccessKey) {
    return null;
  }

  return {
    accountId,
    bucket,
    accessKeyId,
    secretAccessKey,
    publicUrl,
  };
}

export function isR2Configured(): boolean {
  return getR2Config() !== null;
}

export function getR2PublicBaseUrl(): string {
  return (
    process.env.R2_PUBLIC_URL?.trim() || "https://cdn.arwndoprtma.space"
  ).replace(/\/+$/, "");
}

export function getPublicBoothAppUrl(): string {
  return (
    process.env.NEXT_PUBLIC_IBOOTH_APP_URL?.trim() ||
    "https://ibooth.arwndoprtma.space"
  ).replace(/\/+$/, "");
}

export interface R2ListedObject {
  key: string;
  size: number;
  lastModified: string | null;
}

export function isValidSessionId(sessionId: string): boolean {
  return /^[a-zA-Z0-9_-]{8,128}$/.test(sessionId);
}

/**
 * Filter R2 keys so they are strictly scoped to `sessions/<sessionId>/` with no traversal.
 */
export function filterValidSessionR2Keys(
  sessionId: string,
  keys: unknown
): string[] {
  if (!isValidSessionId(sessionId) || !Array.isArray(keys)) {
    return [];
  }
  const prefix = `sessions/${sessionId}/`;
  const seen = new Set<string>();
  const valid: string[] = [];

  for (const raw of keys) {
    if (typeof raw !== "string") continue;
    const key = raw.trim();
    if (!key.startsWith(prefix)) continue;
    if (key.length <= prefix.length || key.length > 512) continue;
    if (key.includes("..") || key.includes("\\") || /[\x00-\x1f\x7f]/.test(key)) {
      continue;
    }
    if (!seen.has(key)) {
      seen.add(key);
      valid.push(key);
    }
    if (valid.length >= 24) break;
  }

  return valid;
}

function unescapeXml(value: string): string {
  return value
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

export function parseListObjectsV2ContentsXml(xml: string): {
  objects: R2ListedObject[];
  isTruncated: boolean;
  nextContinuationToken?: string;
} {
  const objects: R2ListedObject[] = [];
  const contentMatches = xml.matchAll(/<Contents>([\s\S]*?)<\/Contents>/g);
  for (const match of contentMatches) {
    const block = match[1];
    const keyMatch = block.match(/<Key>([\s\S]*?)<\/Key>/);
    const key = keyMatch ? unescapeXml(keyMatch[1].trim()) : "";
    if (!key) continue;

    const sizeMatch = block.match(/<Size>(\d+)<\/Size>/);
    const size = sizeMatch ? Number(sizeMatch[1]) : 0;

    const modMatch = block.match(/<LastModified>([\s\S]*?)<\/LastModified>/);
    const lastModified = modMatch ? unescapeXml(modMatch[1].trim()) : null;

    objects.push({
      key,
      size: Number.isFinite(size) ? size : 0,
      lastModified,
    });
  }

  const truncatedMatch = xml.match(/<IsTruncated>(true|false)<\/IsTruncated>/i);
  const isTruncated = truncatedMatch
    ? truncatedMatch[1].toLowerCase() === "true"
    : false;

  const tokenMatch = xml.match(
    /<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/
  );
  const nextContinuationToken = tokenMatch
    ? unescapeXml(tokenMatch[1].trim())
    : undefined;

  return { objects, isTruncated, nextContinuationToken };
}

export function parseListObjectsV2Xml(xml: string): {
  keys: string[];
  isTruncated: boolean;
  nextContinuationToken?: string;
} {
  const parsed = parseListObjectsV2ContentsXml(xml);
  return {
    keys: parsed.objects.map((o) => o.key),
    isTruncated: parsed.isTruncated,
    nextContinuationToken: parsed.nextContinuationToken,
  };
}

function encodeRfc3986(value: string): string {
  return encodeURIComponent(value).replace(
    /[!'()*]/g,
    (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`
  );
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function sha256Hex(data: string): string {
  return crypto.createHash("sha256").update(data, "utf8").digest("hex");
}

function getSigningKey(
  secretAccessKey: string,
  dateStamp: string,
  region: string,
  service: string
): Buffer {
  const kDate = hmacSha256(`AWS4${secretAccessKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, service);
  return hmacSha256(kService, "aws4_request");
}

async function signedR2Request(params: {
  config: R2Config;
  method: "GET" | "DELETE";
  pathSegments: string[];
  query?: Record<string, string>;
}): Promise<Response> {
  const { config, method, pathSegments, query = {} } = params;
  const region = "auto";
  const service = "s3";
  const host = `${config.accountId}.r2.cloudflarestorage.com`;

  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;

  const encodedPath = pathSegments.map(encodeRfc3986).join("/");
  const canonicalUri = `/${encodeRfc3986(config.bucket)}${encodedPath ? `/${encodedPath}` : ""}`;

  const canonicalQueryString = Object.entries(query)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${encodeRfc3986(k)}=${encodeRfc3986(v)}`)
    .join("&");

  const canonicalHeaders =
    `host:${host}\n` +
    `x-amz-content-sha256:${EMPTY_SHA256}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = "host;x-amz-content-sha256;x-amz-date";

  const canonicalRequest = [
    method,
    canonicalUri,
    canonicalQueryString,
    canonicalHeaders,
    signedHeaders,
    EMPTY_SHA256,
  ].join("\n");

  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    credentialScope,
    sha256Hex(canonicalRequest),
  ].join("\n");

  const signingKey = getSigningKey(
    config.secretAccessKey,
    dateStamp,
    region,
    service
  );
  const signature = crypto
    .createHmac("sha256", signingKey)
    .update(stringToSign, "utf8")
    .digest("hex");

  const authorization = `AWS4-HMAC-SHA256 Credential=${config.accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const url = `https://${host}${canonicalUri}${canonicalQueryString ? `?${canonicalQueryString}` : ""}`;

  return fetch(url, {
    method,
    headers: {
      Host: host,
      "x-amz-content-sha256": EMPTY_SHA256,
      "x-amz-date": amzDate,
      Authorization: authorization,
    },
  });
}

export async function listR2ObjectEntriesByPrefix(
  prefix: string
): Promise<R2ListedObject[]> {
  const config = getR2Config();
  if (!config) {
    throw new Error("R2 storage is not configured");
  }

  const allObjects: R2ListedObject[] = [];
  let continuationToken: string | undefined;

  for (let page = 0; page < 10; page++) {
    const query: Record<string, string> = {
      "list-type": "2",
      prefix,
    };
    if (continuationToken) {
      query["continuation-token"] = continuationToken;
    }

    const res = await signedR2Request({
      config,
      method: "GET",
      pathSegments: [],
      query,
    });

    const bodyText = await res.text();
    if (!res.ok) {
      throw new Error(
        `R2 list failed (${res.status}): ${bodyText.slice(0, 200)}`
      );
    }

    const parsed = parseListObjectsV2ContentsXml(bodyText);
    allObjects.push(...parsed.objects);

    if (!parsed.isTruncated || !parsed.nextContinuationToken) {
      break;
    }
    continuationToken = parsed.nextContinuationToken;
  }

  return allObjects;
}

export async function listR2ObjectsByPrefix(prefix: string): Promise<string[]> {
  const entries = await listR2ObjectEntriesByPrefix(prefix);
  return entries.map((e) => e.key);
}

export async function getR2ObjectText(key: string): Promise<string | null> {
  const config = getR2Config();
  if (!config) {
    throw new Error("R2 storage is not configured");
  }

  const res = await signedR2Request({
    config,
    method: "GET",
    pathSegments: key.split("/").filter(Boolean),
  });

  if (res.status === 404) {
    return null;
  }

  const text = await res.text();
  if (!res.ok) {
    throw new Error(
      `R2 get failed for ${key} (${res.status}): ${text.slice(0, 200)}`
    );
  }

  return text;
}

export async function deleteR2Object(key: string): Promise<void> {
  const config = getR2Config();
  if (!config) {
    throw new Error("R2 storage is not configured");
  }

  const res = await signedR2Request({
    config,
    method: "DELETE",
    pathSegments: key.split("/").filter(Boolean),
  });

  if (res.status === 200 || res.status === 204 || res.status === 404) {
    return;
  }

  const text = await res.text().catch(() => "");
  throw new Error(
    `R2 delete failed for ${key} (${res.status}): ${text.slice(0, 200)}`
  );
}

export async function deleteSharedOutputFromR2(
  sessionId: string,
  knownKeys?: unknown
): Promise<{ deletedKeys: string[] }> {
  if (!isValidSessionId(sessionId)) {
    throw new Error("Invalid sessionId for R2 deletion");
  }

  const prefix = `sessions/${sessionId}/`;
  const listedKeys = await listR2ObjectsByPrefix(prefix);
  const safeKnownKeys = filterValidSessionR2Keys(sessionId, knownKeys);

  const uniqueKeys = Array.from(new Set([...listedKeys, ...safeKnownKeys]));
  if (uniqueKeys.length === 0) {
    return { deletedKeys: [] };
  }

  await Promise.all(uniqueKeys.map((key) => deleteR2Object(key)));
  return { deletedKeys: uniqueKeys };
}

export interface ValidatedSharedOutputPayload {
  sessionId: string;
  templateName: string;
  shareUrl: string;
  manifestUrl: string | null;
  stripUrl: string | null;
  liveVideoUrl: string | null;
  liveReelUrl: string | null;
  loopGifUrl: string | null;
  photoUrls: string[];
  r2Keys: string[];
  totalSizeBytes: number;
  expiresAt: string;
}

function normalizeHttpUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function validateSharedOutputPayload(
  raw: unknown
):
  | { ok: true; data: ValidatedSharedOutputPayload }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") {
    return { ok: false, error: "Payload harus berupa objek JSON" };
  }

  const body = raw as Record<string, unknown>;
  const sessionId =
    typeof body.sessionId === "string" ? body.sessionId.trim() : "";

  if (!isValidSessionId(sessionId)) {
    return { ok: false, error: "sessionId tidak valid" };
  }

  const shareUrl = normalizeHttpUrl(body.shareUrl);
  if (!shareUrl) {
    return { ok: false, error: "shareUrl tidak valid" };
  }

  const rawTemplate =
    typeof body.templateName === "string" ? body.templateName.trim() : "";
  const templateName = (rawTemplate || "iBooth Photo").slice(0, 120);

  const manifestUrl = normalizeHttpUrl(body.manifestUrl);
  const stripUrl = normalizeHttpUrl(body.stripUrl);
  const liveVideoUrl = normalizeHttpUrl(body.liveVideoUrl);
  const liveReelUrl = normalizeHttpUrl(body.liveReelUrl);
  const loopGifUrl = normalizeHttpUrl(body.loopGifUrl);

  const photoUrls: string[] = [];
  if (Array.isArray(body.photoUrls)) {
    for (const item of body.photoUrls) {
      const normalized = normalizeHttpUrl(item);
      if (normalized) {
        photoUrls.push(normalized);
      }
      if (photoUrls.length >= 16) break;
    }
  }

  const r2Keys = filterValidSessionR2Keys(sessionId, body.r2Keys);

  const parsedSize = Number(body.totalSizeBytes);
  const totalSizeBytes =
    Number.isFinite(parsedSize) && parsedSize >= 0
      ? Math.min(1024 * 1024 * 1024, Math.round(parsedSize))
      : 0;

  let expiresAt: string;
  if (typeof body.expiresAt === "string" && body.expiresAt.trim()) {
    const ms = Date.parse(body.expiresAt);
    if (!Number.isFinite(ms)) {
      return { ok: false, error: "expiresAt tidak valid" };
    }
    expiresAt = new Date(ms).toISOString();
  } else {
    expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  }

  return {
    ok: true,
    data: {
      sessionId,
      templateName,
      shareUrl,
      manifestUrl,
      stripUrl,
      liveVideoUrl,
      liveReelUrl,
      loopGifUrl,
      photoUrls,
      r2Keys,
      totalSizeBytes,
      expiresAt,
    },
  };
}
