import { concatBytes, fromHex, keccak, toHex, utf8ToBytes, type Hex } from "./bytes.ts";

/**
 * Minimal Intel TDX quote (v4, TD 1.0 report body) field extraction.
 * Layout: 48-byte header, then the 584-byte TD report body.
 * Signature chain verification (DCAP) is NOT done here: that is ECDSA all the
 * way down, which is exactly the part that stops being trustworthy at Q-Day.
 */
const HEADER = 48;
const OFF = {
  mrTd: 136,
  rtmr0: 328,
  rtmr1: 376,
  rtmr2: 424,
  rtmr3: 472,
  reportData: 520,
} as const;

export interface TdxFields {
  version: number;
  teeType: number;
  mrTd: Hex;
  rtmr: [Hex, Hex, Hex, Hex];
  reportData: Hex;
}

export function parseTdxQuote(quote: Uint8Array): TdxFields {
  if (quote.length < HEADER + 584) throw new Error(`TDX quote too short (${quote.length} bytes)`);
  const dv = new DataView(quote.buffer, quote.byteOffset, quote.byteLength);
  const version = dv.getUint16(0, true);
  const teeType = dv.getUint32(4, true);
  const slice = (off: number, len: number) => quote.slice(HEADER + off, HEADER + off + len);
  return {
    version,
    teeType,
    mrTd: toHex(slice(OFF.mrTd, 48)),
    rtmr: [
      toHex(slice(OFF.rtmr0, 48)),
      toHex(slice(OFF.rtmr1, 48)),
      toHex(slice(OFF.rtmr2, 48)),
      toHex(slice(OFF.rtmr3, 48)),
    ],
    reportData: toHex(slice(OFF.reportData, 64)),
  };
}

/** One bytes32 that summarises what code is running: keccak(MRTD || RTMR0..3). */
export function measurementOf(f: TdxFields): Hex {
  return toHex(keccak(concatBytes(fromHex(f.mrTd), ...f.rtmr.map(fromHex))));
}

/**
 * A quote-shaped blob for running without TDX hardware. It is clearly marked:
 * version 0xffff, tee type 0, and the MRTD is keccak("LONGPROOF SIMULATED TEE")
 * repeated. Verifiers reject it unless the policy explicitly allows simulation.
 */
export const SIM_QUOTE_VERSION = 0xffff;

/** Assemble the header + TD report body fields we care about (no signature section). */
export function buildQuote(f: { version: number; teeType: number; mrTd: Uint8Array; rtmr: Uint8Array[]; reportData: Uint8Array }): Uint8Array {
  if (f.reportData.length !== 64) throw new Error("report_data must be 64 bytes");
  const q = new Uint8Array(HEADER + 584);
  const dv = new DataView(q.buffer);
  dv.setUint16(0, f.version, true);
  dv.setUint32(4, f.teeType, true);
  q.set(f.mrTd, HEADER + OFF.mrTd);
  const offs = [OFF.rtmr0, OFF.rtmr1, OFF.rtmr2, OFF.rtmr3];
  f.rtmr.forEach((r, i) => q.set(r, HEADER + offs[i]));
  q.set(f.reportData, HEADER + OFF.reportData);
  return q;
}

export function simulatedQuote(reportData: Uint8Array, codeHash: Uint8Array): Uint8Array {
  const tag = keccak(utf8ToBytes("LONGPROOF SIMULATED TEE"));
  const z = new Uint8Array(48);
  return buildQuote({
    version: SIM_QUOTE_VERSION,
    teeType: 0,
    mrTd: concatBytes(tag, tag.slice(0, 16)),
    rtmr: [z, z, z, concatBytes(codeHash, codeHash.slice(0, 16))],
    reportData,
  });
}

export function isSimulated(f: TdxFields): boolean {
  return f.version === SIM_QUOTE_VERSION;
}
