import { mldsa87 } from "@qorechain/pqc";
import type { Hex } from "./bytes.ts";
import { MLDSA87_PK_LEN, anchorMessage, enclaveIdOf, popMessage } from "./protocol.ts";

export interface EnclaveRecord {
  enrolledAt: number;
  quoteHash: Hex;
  measurement: Hex;
}

/** What a verifier needs from the on-chain registry. Times are unix seconds, 0 = never. */
export interface RegistryView {
  readonly label: string;
  qdayAt(): Promise<number>;
  /** The on-chain enrolment record, or null if this enclave never enrolled. */
  enclave(enclaveId: Hex): Promise<EnclaveRecord | null>;
  anchoredAt(digest: Hex): Promise<number>;
  /** Ask the chain's own ML-DSA verifier (QoreChain pqcVerify precompile). Optional. */
  pqcVerify?(pubkey: Uint8Array, sig: Uint8Array, msg: Uint8Array): Promise<boolean>;
}

/**
 * In-memory mirror of contracts/src/LongproofRegistry.sol, same rules, same
 * revert reasons. Used by tests and the offline demo; the app talks to the real
 * contract on QoreChain testnet through the same RegistryView interface.
 */
export class LocalRegistry implements RegistryView {
  readonly label = "local registry mirror";
  private _qdayAt = 0;
  private enrolled = new Map<string, EnclaveRecord>();
  private anchored = new Map<string, { at: number; enclaveId: Hex }>();
  constructor(private clock: () => number = () => Math.floor(Date.now() / 1000)) {}

  async qdayAt() {
    return this._qdayAt;
  }
  async enclave(id: Hex) {
    return this.enrolled.get(id.toLowerCase()) ?? null;
  }
  async anchoredAt(digest: Hex) {
    return this.anchored.get(digest.toLowerCase())?.at ?? 0;
  }
  async pqcVerify(pk: Uint8Array, sig: Uint8Array, msg: Uint8Array) {
    return mldsa87.verify(pk, msg, sig);
  }

  /** Only the steward can call this on-chain. After it, no new enclave can enrol. */
  declareQDay() {
    if (this._qdayAt !== 0) throw new Error("Q-Day already declared");
    this._qdayAt = this.clock();
  }

  enrol(pqPubkey: Uint8Array, quoteHash: Hex, measurement: Hex, popSig: Uint8Array): Hex {
    if (this._qdayAt !== 0) throw new Error("enrolment closed: Q-Day declared");
    if (pqPubkey.length !== MLDSA87_PK_LEN) throw new Error("bad ML-DSA-87 key length");
    const id = enclaveIdOf(pqPubkey);
    if (this.enrolled.has(id)) throw new Error("already enrolled");
    if (!mldsa87.verify(pqPubkey, popMessage(id, quoteHash, measurement), popSig))
      throw new Error("bad proof of possession");
    this.enrolled.set(id, { enrolledAt: this.clock(), quoteHash, measurement });
    return id;
  }

  anchor(pqPubkey: Uint8Array, digest: Hex, sig: Uint8Array) {
    const id = enclaveIdOf(pqPubkey);
    if (!this.enrolled.has(id)) throw new Error("enclave not enrolled");
    if (this.anchored.has(digest.toLowerCase())) throw new Error("already anchored");
    if (!mldsa87.verify(pqPubkey, anchorMessage(id, digest), sig)) throw new Error("bad PQC signature");
    this.anchored.set(digest.toLowerCase(), { at: this.clock(), enclaveId: id });
  }
}
