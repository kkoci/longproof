// Writes contracts/test/vectors.json: fixed ML-DSA-87 key, messages and signatures.
// The Solidity tests check the contract builds byte-identical messages, and
// `npm run chain -- check-precompile` sends the same vector to QoreChain's pqcVerify.
import { writeFileSync } from "node:fs";
import { mldsa87 } from "@qorechain/pqc";
import { keccakHex, toHex, utf8ToBytes } from "../src/bytes.ts";
import { POP_TAG, RECEIPT_TAG, anchorMessage, enclaveIdOf, popMessage } from "../src/protocol.ts";

const seed = new Uint8Array(32).fill(7);
const kp = mldsa87.keygen(seed);
const enclaveId = enclaveIdOf(kp.publicKey);
const quoteHash = keccakHex(utf8ToBytes("vector quote"));
const measurement = keccakHex(utf8ToBytes("vector measurement"));
const digest = keccakHex(utf8ToBytes("vector receipt body"));
const anchorMsg = anchorMessage(enclaveId, digest);
const popMsg = popMessage(enclaveId, quoteHash, measurement);
const v = {
  receiptTag: toHex(RECEIPT_TAG),
  popTag: toHex(POP_TAG),
  pqPubkey: toHex(kp.publicKey),
  enclaveId,
  quoteHash,
  measurement,
  digest,
  anchorMsg: toHex(anchorMsg),
  anchorSig: toHex(mldsa87.sign(kp.secretKey, anchorMsg)),
  popMsg: toHex(popMsg),
  popSig: toHex(mldsa87.sign(kp.secretKey, popMsg)),
};
writeFileSync(new URL("../../contracts/test/vectors.json", import.meta.url), JSON.stringify(v, null, 2) + "\n");
console.log("wrote contracts/test/vectors.json, enclaveId", enclaveId);
