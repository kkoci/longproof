import { concatBytes, fromHex, keccak, sha512, toHex, utf8ToBytes, type Hex } from "./bytes.ts";

/**
 * Byte layouts shared with contracts/src/LongproofRegistry.sol.
 * Any change here must be mirrored there (test/vectors.json pins them).
 */
export const RECEIPT_TAG = keccak(utf8ToBytes("LONGPROOF_RECEIPT_V1"));
export const POP_TAG = keccak(utf8ToBytes("LONGPROOF_POP_V1"));
export const ENROL_DOMAIN = utf8ToBytes("LONGPROOF_ENROL_V1");

export const MLDSA87_PK_LEN = 2592;
export const MLDSA87_SIG_LEN = 4627;

/** enclaveId = keccak256(ML-DSA-87 public key). Same as the contract. */
export function enclaveIdOf(pqPubkey: Uint8Array): Hex {
  return toHex(keccak(pqPubkey));
}

/**
 * The 64 bytes the enclave puts in TDX report_data. Binds the post-quantum key
 * (and the legacy classical key) to "this genuine TD running this code".
 */
export function reportDataFor(pqPubkey: Uint8Array, classicalPubkey: Uint8Array): Uint8Array {
  return sha512(concatBytes(ENROL_DOMAIN, pqPubkey, classicalPubkey));
}

/** 96 bytes: RECEIPT_TAG || enclaveId || digest. Chain-agnostic on purpose. */
export function anchorMessage(enclaveId: Hex, digest: Hex): Uint8Array {
  return concatBytes(RECEIPT_TAG, fromHex(enclaveId), fromHex(digest));
}

/** 128 bytes: POP_TAG || enclaveId || quoteHash || measurement. */
export function popMessage(enclaveId: Hex, quoteHash: Hex, measurement: Hex): Uint8Array {
  return concatBytes(POP_TAG, fromHex(enclaveId), fromHex(quoteHash), fromHex(measurement));
}
