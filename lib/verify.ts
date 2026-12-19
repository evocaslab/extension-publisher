// Pure Web Crypto Ed25519 signature verification and SHA-256 read-back hashing
// (docs/design/publisher.md, "Signature check before Nextcloud write").

export type VerifyResult = { ok: true } | { ok: false; reason: string };

export type PublicKeyInput = CryptoKey | Uint8Array | string;
export type SignatureInput = Uint8Array | string;

const ED25519_SIGNATURE_BYTES = 64;
const ED25519_RAW_PUBLIC_KEY_BYTES = 32;
const PEM_PUBLIC_KEY_PATTERN = /^-----BEGIN PUBLIC KEY-----([\s\S]+?)-----END PUBLIC KEY-----$/;
const HEX_PATTERN = /^[0-9a-fA-F]+$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/]*={0,2}$/;

function toBufferSource(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  return new Uint8Array(bytes);
}

function decodeHex(hex: string): Uint8Array<ArrayBuffer> | null {
  if (hex.length === 0 || hex.length % 2 !== 0 || !HEX_PATTERN.test(hex)) {
    return null;
  }
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < hex.length; i += 2) {
    out[i / 2] = Number.parseInt(hex.slice(i, i + 2), 16);
  }
  return out;
}

function decodeBase64(text: string): Uint8Array<ArrayBuffer> | null {
  const compact = text.replace(/\s+/g, "");
  if (compact.length === 0) {
    return null;
  }
  const normalized = compact.replace(/-/g, "+").replace(/_/g, "/");
  const remainder = normalized.length % 4;
  if (remainder === 1) {
    return null;
  }
  const padded = remainder === 0 || normalized.includes("=") ? normalized : normalized.padEnd(normalized.length + (4 - remainder), "=");
  if (padded.length % 4 !== 0 || !BASE64_PATTERN.test(padded)) {
    return null;
  }
  try {
    const binary = atob(padded);
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      out[i] = binary.charCodeAt(i);
    }
    return out;
  } catch {
    return null;
  }
}

function decodeBytesString(text: string): Uint8Array<ArrayBuffer> | null {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return null;
  }
  return decodeHex(trimmed) ?? decodeBase64(trimmed);
}

function isCryptoKeyValue(value: PublicKeyInput): value is CryptoKey {
  if (typeof CryptoKey !== "undefined" && value instanceof CryptoKey) {
    return true;
  }
  return typeof value === "object" && !(value instanceof Uint8Array) && "type" in value && "algorithm" in value;
}

function importEd25519PublicKey(publicKey: PublicKeyInput, subtle: SubtleCrypto): Promise<CryptoKey> {
  if (isCryptoKeyValue(publicKey)) {
    return Promise.resolve(publicKey);
  }

  if (publicKey instanceof Uint8Array) {
    if (publicKey.byteLength === 0) {
      throw new Error("Public key is empty.");
    }
    const format = publicKey.byteLength === ED25519_RAW_PUBLIC_KEY_BYTES ? "raw" : "spki";
    return subtle.importKey(format, toBufferSource(publicKey), "Ed25519", false, ["verify"]);
  }

  const trimmed = publicKey.trim();
  if (trimmed.length === 0) {
    throw new Error("Public key is empty.");
  }

  const pemMatch = PEM_PUBLIC_KEY_PATTERN.exec(trimmed);
  if (pemMatch !== null) {
    const pemBody = pemMatch[1];
    const spkiBytes = pemBody === undefined ? null : decodeBase64(pemBody);
    if (spkiBytes === null) {
      throw new Error("Public key PEM is malformed.");
    }
    return subtle.importKey("spki", spkiBytes, "Ed25519", false, ["verify"]);
  }

  const decoded = decodeBytesString(trimmed);
  if (decoded === null) {
    throw new Error("Public key is not valid hex, base64, or PEM.");
  }
  const format = decoded.byteLength === ED25519_RAW_PUBLIC_KEY_BYTES ? "raw" : "spki";
  return subtle.importKey(format, decoded, "Ed25519", false, ["verify"]);
}

function decodeSignature(signature: SignatureInput): Uint8Array<ArrayBuffer> {
  if (signature instanceof Uint8Array) {
    if (signature.byteLength !== ED25519_SIGNATURE_BYTES) {
      throw new Error(`Invalid signature length: expected ${String(ED25519_SIGNATURE_BYTES)} bytes, got ${String(signature.byteLength)}.`);
    }
    return toBufferSource(signature);
  }

  const trimmed = signature.trim();
  if (trimmed.length === 0) {
    throw new Error("Signature is empty.");
  }

  const decoded = decodeBytesString(trimmed);
  if (decoded === null) {
    throw new Error("Signature is not valid base64 or hex.");
  }
  if (decoded.byteLength !== ED25519_SIGNATURE_BYTES) {
    throw new Error(`Invalid signature length: expected ${String(ED25519_SIGNATURE_BYTES)} bytes, got ${String(decoded.byteLength)}.`);
  }
  return decoded;
}

/**
 * Verifies an Ed25519 signature over `zipBytes` using Web Crypto.
 * Never throws on malformed keys or signatures; returns `{ ok: false, reason }`.
 */
export async function verifyPackageSignature(
  zipBytes: Uint8Array,
  signatureBytesOrBase64: SignatureInput,
  publicKey: PublicKeyInput,
  subtle: SubtleCrypto = globalThis.crypto.subtle,
): Promise<VerifyResult> {
  try {
    const signatureBytes = decodeSignature(signatureBytesOrBase64);
    const key = await importEd25519PublicKey(publicKey, subtle);
    const valid = await subtle.verify("Ed25519", key, signatureBytes, toBufferSource(zipBytes));
    return valid ? { ok: true } : { ok: false, reason: "Signature verification failed." };
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    return { ok: false, reason };
  }
}

/** Computes the lowercase 64-character SHA-256 hex digest of `bytes` for read-back verification. */
export async function computeSha256Hex(
  bytes: Uint8Array,
  subtle: SubtleCrypto = globalThis.crypto.subtle,
): Promise<string> {
  const digest = await subtle.digest("SHA-256", toBufferSource(bytes));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
