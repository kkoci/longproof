import { p256 } from "@noble/curves/nist.js";
import { mldsa87 } from "@qorechain/pqc";
import { fromB64, fromHex, keccakHex, randomBytes, sha256, toB64, toHex, utf8ToBytes, type Hex } from "./bytes.ts";
import { enclaveIdOf, popMessage, reportDataFor } from "./protocol.ts";
import { measurementOf, parseTdxQuote, simulatedQuote } from "./tdx.ts";

export interface EnclaveKeys {
  pq: { publicKey: Uint8Array; secretKey: Uint8Array };
  classical: { publicKey: Uint8Array; secretKey: Uint8Array };
}

export interface Enrolment {
  v: "longproof/enrolment/1";
  enclaveId: Hex;
  pqAlg: "ML-DSA-87";
  pqPubkey: string; // base64, 2592 bytes
  classicalAlg: "ECDSA-P256";
  classicalPubkey: Hex; // compressed, 33 bytes
  quote: { type: "tdx" | "simulated"; hex: Hex };
  reportData: Hex;
  quoteHash: Hex;
  measurement: Hex;
  popSig: string; // base64 ML-DSA-87 over popMessage()
  createdAt: string;
}

/** Fresh keys. In the agent this runs inside the TD, so the secret keys never leave it. */
export function generateEnclaveKeys(): EnclaveKeys {
  return {
    pq: mldsa87.keygen(randomBytes(32)),
    classical: p256.keygen(),
  };
}

export type QuoteProvider = (reportData: Uint8Array) => Promise<{ type: "tdx" | "simulated"; quote: Uint8Array }>;

/** Quote provider for machines without TDX. The quote is marked as simulated. */
export function simulatedQuoteProvider(codeIdentity: string): QuoteProvider {
  const codeHash = sha256(utf8ToBytes(codeIdentity));
  return async (reportData) => ({ type: "simulated", quote: simulatedQuote(reportData, codeHash) });
}

export async function createEnrolment(keys: EnclaveKeys, getQuote: QuoteProvider): Promise<Enrolment> {
  const reportData = reportDataFor(keys.pq.publicKey, keys.classical.publicKey);
  const { type, quote } = await getQuote(reportData);
  const fields = parseTdxQuote(quote);
  if (fields.reportData !== toHex(reportData)) throw new Error("quote does not carry our report_data");
  const enclaveId = enclaveIdOf(keys.pq.publicKey);
  const quoteHash = keccakHex(quote);
  const measurement = measurementOf(fields);
  const popSig = mldsa87.sign(keys.pq.secretKey, popMessage(enclaveId, quoteHash, measurement), { hedged: true });
  return {
    v: "longproof/enrolment/1",
    enclaveId,
    pqAlg: "ML-DSA-87",
    pqPubkey: toB64(keys.pq.publicKey),
    classicalAlg: "ECDSA-P256",
    classicalPubkey: toHex(keys.classical.publicKey),
    quote: { type, hex: toHex(quote) },
    reportData: toHex(reportData),
    quoteHash,
    measurement,
    popSig: toB64(popSig),
    createdAt: new Date().toISOString(),
  };
}

export function enrolmentPubkey(e: Enrolment): Uint8Array {
  return fromB64(e.pqPubkey);
}

export function enrolmentQuote(e: Enrolment): Uint8Array {
  return fromHex(e.quote.hex);
}
