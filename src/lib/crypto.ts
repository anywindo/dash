import crypto from "node:crypto";

export interface EncryptedSecret {
  encrypted: string;
  iv: string;
  hint: string;
  keyVersion: number;
}

export function getMasterKey(overrideBase64?: string): Buffer {
  const raw = (overrideBase64 ?? process.env.PAYMENT_MASTER_KEY ?? "").trim();
  if (!raw) {
    throw new Error("PAYMENT_MASTER_KEY is not configured");
  }
  const buf = Buffer.from(raw, "base64");
  if (buf.length !== 32) {
    throw new Error(
      `PAYMENT_MASTER_KEY must decode to exactly 32 bytes (got ${buf.length})`
    );
  }
  return buf;
}

export function maskServerKeyHint(serverKey: string): string {
  const trimmed = serverKey.trim();
  if (trimmed.length <= 4) {
    return "••••";
  }
  return `••••${trimmed.slice(-4)}`;
}

export function encryptServerKey(
  plaintext: string,
  masterKeyBase64?: string
): EncryptedSecret {
  const trimmed = plaintext.trim();
  if (!trimmed) {
    throw new Error("Server key cannot be empty");
  }

  const key = getMasterKey(masterKeyBase64);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([
    cipher.update(trimmed, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return {
    encrypted: `${ciphertext.toString("base64")}.${authTag.toString("base64")}`,
    iv: iv.toString("base64"),
    hint: maskServerKeyHint(trimmed),
    keyVersion: 1,
  };
}

export function decryptServerKey(
  encrypted: string,
  ivBase64: string,
  masterKeyBase64?: string
): string {
  const parts = encrypted.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error("Invalid encrypted server key format");
  }

  const key = getMasterKey(masterKeyBase64);
  const iv = Buffer.from(ivBase64, "base64");
  if (iv.length !== 12) {
    throw new Error(`Invalid AES-GCM IV length: ${iv.length}`);
  }

  const ciphertext = Buffer.from(parts[0], "base64");
  const authTag = Buffer.from(parts[1], "base64");
  if (authTag.length !== 16) {
    throw new Error(`Invalid AES-GCM auth tag length: ${authTag.length}`);
  }

  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(authTag);

  const plaintext = Buffer.concat([
    decipher.update(ciphertext),
    decipher.final(),
  ]);
  return plaintext.toString("utf8");
}

export function computeMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmountRaw: string,
  serverKey: string
): string {
  return crypto
    .createHash("sha512")
    .update(`${orderId}${statusCode}${grossAmountRaw}${serverKey}`, "utf8")
    .digest("hex");
}

export function verifyMidtransSignature(params: {
  orderId: string;
  statusCode: string;
  grossAmountRaw: string;
  serverKey: string;
  signatureKey: string;
}): boolean {
  const candidate = params.signatureKey.trim().toLowerCase();
  if (!/^[0-9a-f]{128}$/.test(candidate)) {
    return false;
  }

  const expected = computeMidtransSignature(
    params.orderId,
    params.statusCode,
    params.grossAmountRaw,
    params.serverKey
  );

  const expectedBuf = Buffer.from(expected, "hex");
  const candidateBuf = Buffer.from(candidate, "hex");
  if (expectedBuf.length !== candidateBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuf, candidateBuf);
}
