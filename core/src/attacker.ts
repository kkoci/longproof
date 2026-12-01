import { p256 } from "@noble/curves/nist.js";
import { mldsa87 } from "@qorechain/pqc";
import { fromB64, fromHex, keccakHex, randomBytes, toB64, toHex } from "./bytes.ts";
import type { Enrolment } from "./enrolment.ts";
import { enclaveIdOf, popMessage, reportDataFor } from "./protocol.ts";
import { bodyDigest, type Receipt, type ReceiptBody } from "./receipt.ts";
import { buildQuote, measurementOf, parseTdxQuote } from "./tdx.ts";

/**
 * Q-Day attacker models, for the demo and the tests.
 *
 * We cannot run Shor's algorithm, so "the attacker recovered the ECDSA secret
 * key from the public key" is modelled by handing the attacker that secret key.
 * Everything the attacker does after that is real.
 */

/** Rewrite a genuine receipt and re-sign it with the recovered classical key. */
export function forgeReceipt(genuine: Receipt, recoveredClassicalSecret: Uint8Array, rewrite: (b: ReceiptBody) => ReceiptBody): Receipt {
  const body = rewrite(structuredClone(genuine.body));
  const digest = bodyDigest(body);
  return {
    body,
    digest,
    // The attacker cannot produce an ML-DSA-87 signature, so it keeps the old one.
    pq: genuine.pq,
    classical: { alg: "ECDSA-P256-SHA256", sig: toHex(p256.sign(fromHex(digest), recoveredClassicalSecret)) },
  };
}

/**
 * Mint a whole fake enclave: the attacker's own keys, and a quote that claims
 * the victim's exact code measurement. With ECDSA broken, Intel's signature on
 * such a quote can be forged too, so a classical verifier has no way to tell.
 */
export function forgeEnclave(victim: Enrolment) {
  const pq = mldsa87.keygen(randomBytes(32));
  const classical = p256.keygen();
  const v = parseTdxQuote(fromHex(victim.quote.hex));
  const reportData = reportDataFor(pq.publicKey, classical.publicKey);
  const quote = buildQuote({ version: v.version, teeType: v.teeType, mrTd: fromHex(v.mrTd), rtmr: v.rtmr.map(fromHex), reportData });
  const enclaveId = enclaveIdOf(pq.publicKey);
  const quoteHash = keccakHex(quote);
  const measurement = measurementOf(parseTdxQuote(quote));
  const enrolment: Enrolment = {
    ...victim,
    enclaveId,
    pqPubkey: toB64(pq.publicKey),
    classicalPubkey: toHex(classical.publicKey),
    quote: { type: victim.quote.type, hex: toHex(quote) },
    reportData: toHex(reportData),
    quoteHash,
    measurement,
    popSig: toB64(mldsa87.sign(pq.secretKey, popMessage(enclaveId, quoteHash, measurement))),
    createdAt: new Date().toISOString(),
  };
  return { keys: { pq, classical }, enrolment };
}

export function pqPubkeyOf(e: Enrolment) {
  return fromB64(e.pqPubkey);
}
