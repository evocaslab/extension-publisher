import { describe, expect, it } from "vitest";

import { computeSha256Hex, verifyPackageSignature } from "./verify";

function asKeyPair(value: CryptoKey | CryptoKeyPair): CryptoKeyPair {
  if ("publicKey" in value && "privateKey" in value) {
    return value;
  }
  throw new Error("Expected CryptoKeyPair from Ed25519 generateKey.");
}

async function generateEd25519KeyPair(): Promise<CryptoKeyPair> {
  const generated = await crypto.subtle.generateKey("Ed25519", true, ["sign", "verify"]);
  return asKeyPair(generated);
}

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }
  return btoa(binary);
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function toPemSpki(spkiBytes: Uint8Array): string {
  const b64 = toBase64(spkiBytes);
  const lines = b64.match(/.{1,64}/g) ?? [];
  return `-----BEGIN PUBLIC KEY-----\n${lines.join("\n")}\n-----END PUBLIC KEY-----`;
}

describe("verifyPackageSignature", () => {
  it("verifies a valid signature with CryptoKey, raw/SPKI Uint8Array, base64, hex, and PEM public keys", async () => {
    const keyPair = await generateEd25519KeyPair();
    const zipBytes = new TextEncoder().encode("PK\x03\x04example-extension-zip-payload");
    const sigBuffer = await crypto.subtle.sign("Ed25519", keyPair.privateKey, zipBytes);
    const sigBytes = new Uint8Array(sigBuffer);

    const rawKey = new Uint8Array(await crypto.subtle.exportKey("raw", keyPair.publicKey));
    const spkiKey = new Uint8Array(await crypto.subtle.exportKey("spki", keyPair.publicKey));

    expect(await verifyPackageSignature(zipBytes, sigBytes, keyPair.publicKey)).toEqual({ ok: true });
    expect(await verifyPackageSignature(zipBytes, sigBytes, rawKey)).toEqual({ ok: true });
    expect(await verifyPackageSignature(zipBytes, sigBytes, spkiKey)).toEqual({ ok: true });
    expect(await verifyPackageSignature(zipBytes, sigBytes, toBase64(rawKey))).toEqual({ ok: true });
    expect(await verifyPackageSignature(zipBytes, sigBytes, toBase64(spkiKey))).toEqual({ ok: true });
    expect(await verifyPackageSignature(zipBytes, sigBytes, toHex(rawKey))).toEqual({ ok: true });
    expect(await verifyPackageSignature(zipBytes, sigBytes, toHex(spkiKey))).toEqual({ ok: true });
    expect(await verifyPackageSignature(zipBytes, sigBytes, toPemSpki(spkiKey))).toEqual({ ok: true });
  });

  it("verifies base64, base64url, and hex signature encodings", async () => {
    const keyPair = await generateEd25519KeyPair();
    const zipBytes = new Uint8Array([1, 2, 3, 4, 5]);
    const sigBytes = new Uint8Array(await crypto.subtle.sign("Ed25519", keyPair.privateKey, zipBytes));
    const sigBase64 = toBase64(sigBytes);
    const sigBase64Url = sigBase64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const sigHex = toHex(sigBytes);

    expect(await verifyPackageSignature(zipBytes, sigBase64, keyPair.publicKey)).toEqual({ ok: true });
    expect(await verifyPackageSignature(zipBytes, sigBase64Url, keyPair.publicKey)).toEqual({ ok: true });
    expect(await verifyPackageSignature(zipBytes, sigHex, keyPair.publicKey)).toEqual({ ok: true });
  });

  it("fails when a single byte of the payload is tampered", async () => {
    const keyPair = await generateEd25519KeyPair();
    const zipBytes = new Uint8Array([10, 20, 30, 40, 50]);
    const sigBytes = new Uint8Array(await crypto.subtle.sign("Ed25519", keyPair.privateKey, zipBytes));

    const tampered = new Uint8Array(zipBytes);
    tampered[2] = (tampered[2] ?? 0) ^ 0xff;

    const result = await verifyPackageSignature(tampered, sigBytes, keyPair.publicKey);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.reason.length).toBeGreaterThan(0);
    }
  });

  it("fails when verified with a different public key", async () => {
    const signingPair = await generateEd25519KeyPair();
    const otherPair = await generateEd25519KeyPair();
    const zipBytes = new TextEncoder().encode("signed-with-key-a");
    const sigBytes = new Uint8Array(await crypto.subtle.sign("Ed25519", signingPair.privateKey, zipBytes));

    const result = await verifyPackageSignature(zipBytes, sigBytes, otherPair.publicKey);
    expect(result.ok).toBe(false);
  });

  it("rejects empty and malformed signatures cleanly without throwing", async () => {
    const keyPair = await generateEd25519KeyPair();
    const zipBytes = new TextEncoder().encode("payload");

    const cases = [
      new Uint8Array(0),
      new Uint8Array(63),
      new Uint8Array(65),
      "",
      "   ",
      "not-valid-base64!!!",
      toBase64(new Uint8Array(32)),
      "deadbeef",
    ];

    for (const badSig of cases) {
      const result = await verifyPackageSignature(zipBytes, badSig, keyPair.publicKey);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason.length).toBeGreaterThan(0);
      }
    }
  });

  it("rejects empty and malformed public keys cleanly without throwing", async () => {
    const keyPair = await generateEd25519KeyPair();
    const zipBytes = new TextEncoder().encode("payload");
    const sigBytes = new Uint8Array(await crypto.subtle.sign("Ed25519", keyPair.privateKey, zipBytes));

    const badKeys = [
      new Uint8Array(0),
      new Uint8Array(16),
      "",
      "   ",
      "not-a-key!!!",
      "-----BEGIN PUBLIC KEY-----\n!!!\n-----END PUBLIC KEY-----",
    ];

    for (const badKey of badKeys) {
      const result = await verifyPackageSignature(zipBytes, sigBytes, badKey);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.reason.length).toBeGreaterThan(0);
      }
    }
  });

  it("uses the injected SubtleCrypto instance", async () => {
    const keyPair = await generateEd25519KeyPair();
    const zipBytes = new TextEncoder().encode("injected");
    const sigBytes = new Uint8Array(await crypto.subtle.sign("Ed25519", keyPair.privateKey, zipBytes));

    let verifyCalled = false;
    const fakeSubtle = {
      verify: (...args: Parameters<SubtleCrypto["verify"]>): Promise<boolean> => {
        verifyCalled = true;
        return crypto.subtle.verify(...args);
      },
    } as SubtleCrypto;

    const result = await verifyPackageSignature(zipBytes, sigBytes, keyPair.publicKey, fakeSubtle);
    expect(verifyCalled).toBe(true);
    expect(result).toEqual({ ok: true });
  });
});

describe("computeSha256Hex", () => {
  it("matches known SHA-256 test vectors in lowercase 64-char hex", async () => {
    const emptyDigest = await computeSha256Hex(new Uint8Array(0));
    expect(emptyDigest).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(emptyDigest).toMatch(/^[0-9a-f]{64}$/);

    const abcDigest = await computeSha256Hex(new TextEncoder().encode("abc"));
    expect(abcDigest).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(abcDigest).toMatch(/^[0-9a-f]{64}$/);
  });

  it("uses the injected SubtleCrypto instance", async () => {
    let digestCalled = false;
    const fakeSubtle = {
      digest: (...args: Parameters<SubtleCrypto["digest"]>): Promise<ArrayBuffer> => {
        digestCalled = true;
        return crypto.subtle.digest(...args);
      },
    } as SubtleCrypto;

    const hex = await computeSha256Hex(new TextEncoder().encode("abc"), fakeSubtle);
    expect(digestCalled).toBe(true);
    expect(hex).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});
