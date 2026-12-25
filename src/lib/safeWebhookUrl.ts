import { lookup } from "node:dns/promises";
import { isIP } from "node:net";

export type WebhookUrlCheck =
  | { ok: true; url: URL }
  | { ok: false; error: string };

function ipv4ToInt(ip: string): number {
  return ip
    .split(".")
    .reduce((acc, octet) => (acc << 8) + (Number(octet) & 255), 0) >>> 0;
}

function inIpv4Range(ip: string, base: string, prefix: number): boolean {
  const mask = prefix === 0 ? 0 : (~0 << (32 - prefix)) >>> 0;
  return (ipv4ToInt(ip) & mask) === (ipv4ToInt(base) & mask);
}

const BLOCKED_IPV4_RANGES: Array<[string, number]> = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

function expandIpv6(ip: string): number[] | null {
  let addr = ip.toLowerCase();
  const zoneIdx = addr.indexOf("%");
  if (zoneIdx >= 0) addr = addr.slice(0, zoneIdx);

  let tailV4: number[] = [];
  const lastColon = addr.lastIndexOf(":");
  const tail = addr.slice(lastColon + 1);
  if (tail.includes(".")) {
    if (isIP(tail) !== 4) return null;
    const n = ipv4ToInt(tail);
    tailV4 = [(n >>> 16) & 0xffff, n & 0xffff];
    addr = `${addr.slice(0, lastColon + 1)}0:0`;
  }

  const [head, rest] = addr.split("::");
  const headParts = head ? head.split(":") : [];
  const restParts = rest !== undefined && rest !== "" ? rest.split(":") : [];
  const missing = 8 - headParts.length - restParts.length;
  if (addr.includes("::") ? missing < 0 : headParts.length !== 8) return null;

  const groups = [
    ...headParts,
    ...(addr.includes("::") ? Array(missing).fill("0") : []),
    ...restParts,
  ].map((g) => parseInt(g || "0", 16));
  if (groups.length !== 8 || groups.some((g) => Number.isNaN(g))) return null;

  if (tailV4.length === 2) {
    groups[6] = tailV4[0];
    groups[7] = tailV4[1];
  }
  return groups;
}

export function isBlockedIpAddress(ip: string): boolean {
  const family = isIP(ip);
  if (family === 4) {
    return BLOCKED_IPV4_RANGES.some(([base, prefix]) => inIpv4Range(ip, base, prefix));
  }
  if (family !== 6) return true;

  const g = expandIpv6(ip);
  if (!g) return true;

  const isUnspecified = g.every((x) => x === 0);
  const isLoopback = g.slice(0, 7).every((x) => x === 0) && g[7] === 1;
  if (isUnspecified || isLoopback) return true;

  // IPv4-mapped (::ffff:a.b.c.d), IPv4-compatible (::a.b.c.d) and NAT64 (64:ff9b::/96) embed an IPv4 address
  const embedsV4 =
    (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) ||
    (g[0] === 0x64 && g[1] === 0xff9b && g.slice(2, 6).every((x) => x === 0));
  if (embedsV4) {
    const v4 = `${g[6] >>> 8}.${g[6] & 255}.${g[7] >>> 8}.${g[7] & 255}`;
    return isBlockedIpAddress(v4);
  }

  const first = g[0];
  if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((first & 0xffc0) === 0xfec0) return true; // fec0::/10 site-local (deprecated)
  if ((first & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (first === 0x2001 && g[1] === 0x0db8) return true; // 2001:db8::/32 documentation
  return false;
}

/**
 * Accepts only https URLs on the default port whose host resolves exclusively to public IPs,
 * so tenant-supplied webhook URLs can't be used to reach internal services.
 */
export async function validatePublicWebhookUrl(raw: string): Promise<WebhookUrlCheck> {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return { ok: false, error: "Webhook URL tidak valid" };
  }

  if (url.protocol !== "https:") {
    return { ok: false, error: "Webhook URL harus menggunakan https://" };
  }
  if (url.username || url.password) {
    return { ok: false, error: "Webhook URL tidak boleh berisi kredensial" };
  }
  if (url.port && url.port !== "443") {
    return { ok: false, error: "Webhook URL hanya boleh memakai port standar HTTPS (443)" };
  }

  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host.endsWith(".localhost") || host.endsWith(".internal") || host.endsWith(".local")) {
    return { ok: false, error: "Webhook URL harus mengarah ke alamat publik" };
  }

  let addresses: string[];
  if (isIP(host)) {
    addresses = [host];
  } else {
    try {
      const resolved = await lookup(host, { all: true, verbatim: true });
      addresses = resolved.map((r) => r.address);
    } catch {
      return { ok: false, error: "Host Webhook URL tidak dapat ditemukan" };
    }
  }

  if (addresses.length === 0 || addresses.some(isBlockedIpAddress)) {
    return { ok: false, error: "Webhook URL harus mengarah ke alamat publik" };
  }

  return { ok: true, url };
}
