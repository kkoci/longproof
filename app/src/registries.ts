import type { Hex, RegistryView } from "@longproof/core";
import { mldsa87 } from "@qorechain/pqc";

export interface Timeline {
  qdayAt: number;
  enrolled: Record<string, { enrolledAt: number; quoteHash: Hex; measurement: Hex }>;
  anchored: Record<string, number>;
}

/** Offline demo: replays the timeline written by `npm run demo:qday`. */
export class TimelineRegistry implements RegistryView {
  readonly label = "offline demo timeline (pqcVerify run locally)";
  constructor(
    private t: Timeline,
    private qday: boolean,
  ) {}
  async qdayAt() {
    return this.qday ? this.t.qdayAt : 0;
  }
  async enclave(id: Hex) {
    return this.t.enrolled[id] ?? null;
  }
  async anchoredAt(d: Hex) {
    return this.t.anchored[d] ?? 0;
  }
  async pqcVerify(pk: Uint8Array, sig: Uint8Array, msg: Uint8Array) {
    // Offline there is no chain; this is the same FIPS 204 check, run locally.
    return mldsa87.verify(pk, msg, sig);
  }
}
