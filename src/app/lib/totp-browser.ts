import QRCode from "qrcode";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

const FIRST_NAMES = [
  "Raka",
  "Nadia",
  "Bagas",
  "Siti",
  "Dina",
  "Fajar",
  "Aulia",
  "Ilham",
  "Citra",
  "Putri",
  "Bayu",
  "Anisa",
];

const LAST_NAMES = [
  "Pratama",
  "Kusuma",
  "Rahmawati",
  "Santoso",
  "Wijaya",
  "Nugroho",
  "Kartika",
  "Maulana",
  "Permata",
  "Saputra",
  "Hidayat",
  "Lestari",
];

function randomInt(max: number): number {
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return arr[0]! % max;
  }
  return Math.floor(Math.random() * max);
}

export interface GeneratedGmailIdentity {
  fullName: string;
  email: string;
  password: string;
}

export function generateGmailTestIdentity(
  customPrefix?: string
): GeneratedGmailIdentity {
  const first = FIRST_NAMES[randomInt(FIRST_NAMES.length)]!;
  const last = LAST_NAMES[randomInt(LAST_NAMES.length)]!;
  const suffix = String(1000 + randomInt(9000));

  const cleanCustom = customPrefix
    ? customPrefix
        .trim()
        .toLowerCase()
        .replace(/@gmail\.com$/i, "")
        .replace(/[^a-z0-9._+-]/g, "")
    : "";

  const localPart = cleanCustom
    ? `${cleanCustom}.${suffix}`
    : `${first.toLowerCase()}.${last.toLowerCase()}.cpns${suffix}`;

  const upper = "ABCDEFGHJKLMNPQRSTUVWXYZ";
  const lower = "abcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const symbols = "!@#";
  const pool = upper + lower + digits;

  const chars = [
    upper[randomInt(upper.length)]!,
    lower[randomInt(lower.length)]!,
    digits[randomInt(digits.length)]!,
    symbols[randomInt(symbols.length)]!,
  ];
  for (let i = 0; i < 8; i++) {
    chars.push(pool[randomInt(pool.length)]!);
  }
  // Shuffle deterministic characters
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [chars[i], chars[j]] = [chars[j]!, chars[i]!];
  }

  return {
    fullName: `${first} ${last}`,
    email: `${localPart}@gmail.com`,
    password: chars.join(""),
  };
}

export function generateBase32SecretBrowser(byteLength = 20): string {
  const bytes = new Uint8Array(byteLength);
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < byteLength; i++) bytes[i] = randomInt(256);
  }
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31]!;
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31]!;
  }
  return output;
}

function decodeBase32(secret: string): Uint8Array {
  const cleaned = secret.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of cleaned) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

export async function generateTotpBrowser(
  secret: string,
  timestampMs = Date.now(),
  periodSec = 30
): Promise<string> {
  if (typeof crypto === "undefined" || !crypto.subtle) {
    return "000000";
  }
  const keyBytes = decodeBase32(secret);
  const rawBuffer = keyBytes.buffer.slice(
    keyBytes.byteOffset,
    keyBytes.byteOffset + keyBytes.byteLength
  ) as ArrayBuffer;
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    rawBuffer,
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"]
  );
  const counter = Math.floor(timestampMs / 1000 / periodSec);
  const counterBuf = new ArrayBuffer(8);
  const view = new DataView(counterBuf);
  view.setUint32(0, Math.floor(counter / 0x100000000));
  view.setUint32(4, counter >>> 0);

  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", cryptoKey, counterBuf));
  const offset = sig[sig.length - 1]! & 0x0f;
  const codeInt =
    ((sig[offset]! & 0x7f) << 24) |
    ((sig[offset + 1]! & 0xff) << 16) |
    ((sig[offset + 2]! & 0xff) << 8) |
    (sig[offset + 3]! & 0xff);

  return String(codeInt % 1_000_000).padStart(6, "0");
}

export async function verifyTotpBrowser(
  secret: string,
  code: string,
  timestampMs = Date.now(),
  windowSteps = 1
): Promise<boolean> {
  const normalized = code.replace(/\s+/g, "");
  if (!/^\d{6}$/.test(normalized)) return false;

  for (let offset = -windowSteps; offset <= windowSteps; offset++) {
    const candidate = await generateTotpBrowser(
      secret,
      timestampMs + offset * 30_000
    );
    if (candidate === normalized) return true;
  }
  return false;
}

export function buildTotpUriBrowser(email: string, secret: string): string {
  const issuer = "Sahabat CPNS";
  const label = encodeURIComponent(`${issuer}:${email}`);
  const params = new URLSearchParams({
    secret,
    issuer,
    algorithm: "SHA1",
    digits: "6",
    period: "30",
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}

export async function renderQrSvgDataUrlBrowser(uri: string): Promise<string> {
  const svg = await QRCode.toString(uri, {
    type: "svg",
    margin: 2,
    width: 220,
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  });
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
