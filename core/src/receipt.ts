import { p256 } from "@noble/curves/nist.js";
import { mldsa87 } from "@qorechain/pqc";
import { fromHex, keccakHex, sha256Hex, toB64, toHex, utf8ToBytes, type Hex } from "./bytes.ts";
import { canonicalize } from "./canonical.ts";
import type { EnclaveKeys, Enrolment } from "./enrolment.ts";
import { anchorMessage } from "./protocol.ts";

export interface ReceiptBody {
  v: "longproof/receipt/1";
  enclaveId: Hex;
  seq: number;
  prev: Hex | null; // digest of the previous receipt from this enclave: a hash chain
  issuedAt: string;
  agent: { name: string; model: string; measurement: Hex };
  input: { sha256: Hex; summary?: string };
  decision: unknown;
}

export interface Receipt {
  body: ReceiptBody;
  digest: Hex; // keccak256(canonical(body))
  pq: { alg: "ML-DSA-87"; sig: string }; // over anchorMessage(enclaveId, digest)
  classical: { alg: "ECDSA-P256-SHA256"; sig: Hex }; // over digest: what verifiers check today
  anchor?: { chainId: number; registry: Hex; txHash: Hex; block?: number };
}

export function bodyDigest(body: ReceiptBody): Hex {
  return keccakHex(utf8ToBytes(canonicalize(body)));
}

export interface IssueArgs {
  keys: EnclaveKeys;
  enrolment: Enrolment;
  seq: number;
  prev: Hex | null;
  agent: { name: string; model: string };
  input: unknown;
  inputSummary?: string;
  decision: unknown;
  now?: Date;
}

export function issueReceipt(a: IssueArgs): Receipt {
  const body: ReceiptBody = {
    v: "longproof/receipt/1",
    enclaveId: a.enrolment.enclaveId,
    seq: a.seq,
    prev: a.prev,
    issuedAt: (a.now ?? new Date()).toISOString(),
    agent: { ...a.agent, measurement: a.enrolment.measurement },
    input: { sha256: sha256Hex(utf8ToBytes(canonicalize(a.input))), summary: a.inputSummary },
    decision: a.decision,
  };
  const digest = bodyDigest(body);
  const pqSig = mldsa87.sign(a.keys.pq.secretKey, anchorMessage(body.enclaveId, digest), { hedged: true });
  const cSig = p256.sign(fromHex(digest), a.keys.classical.secretKey);
  return {
    body,
    digest,
    pq: { alg: "ML-DSA-87", sig: toB64(pqSig) },
    classical: { alg: "ECDSA-P256-SHA256", sig: toHex(cSig) },
  };
}
