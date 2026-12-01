import { bytesToHex, hexToBytes, utf8ToBytes, concatBytes } from "@noble/hashes/utils.js";
import { keccak_256 } from "@noble/hashes/sha3.js";
import { sha256, sha512 } from "@noble/hashes/sha2.js";

export { utf8ToBytes, concatBytes };

export type Hex = `0x${string}`;

export function toHex(b: Uint8Array): Hex {
  return `0x${bytesToHex(b)}`;
}

export function fromHex(h: string): Uint8Array {
  return hexToBytes(h.startsWith("0x") ? h.slice(2) : h);
}

// Browser-safe base64 (the verifier app runs this same code).
export function toB64(b: Uint8Array): string {
  let s = "";
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
  return btoa(s);
}

export function fromB64(s: string): Uint8Array {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export const keccak = (b: Uint8Array): Uint8Array => keccak_256(b);
export const keccakHex = (b: Uint8Array): Hex => toHex(keccak_256(b));
export const sha256Hex = (b: Uint8Array): Hex => toHex(sha256(b));
export { sha256, sha512 };

export function eqBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

export function randomBytes(n: number): Uint8Array {
  const out = new Uint8Array(n);
  globalThis.crypto.getRandomValues(out);
  return out;
}
