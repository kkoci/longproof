import { p256 } from "@noble/curves/nist.js";
import { mldsa87 } from "@qorechain/pqc";
import { fromB64, fromHex, keccakHex, toHex } from "./bytes.ts";
import { enrolmentPubkey, enrolmentQuote, type Enrolment } from "./enrolment.ts";
import { anchorMessage, enclaveIdOf, popMessage, reportDataFor } from "./protocol.ts";
import { bodyDigest, type Receipt } from "./receipt.ts";
import type { RegistryView } from "./registry.ts";
import { isSimulated, measurementOf, parseTdxQuote } from "./tdx.ts";

/**
 * pass      check holds
 * fail      check fails: the receipt is rejected
 * warn      holds with a caveat, or optional evidence is missing
 * untrusted the check rests on classical crypto and the policy says that is broken
 * skip      not enough information to run it
 */
export type Status = "pass" | "fail" | "warn" | "untrusted" | "skip";
export type Basis = "hash" | "post-quantum" | "classical" | "chain";
export interface Check {
  id: string;
  label: string;
  status: Status;
  basis: Basis;
  detail: string;
}
export interface Verdict {
  verifier: "longproof" | "classical";
  ok: boolean;
  checks: Check[];
}
export interface Policy {
  /** Assume ECDSA (receipt sigs, TDX quote chain, PCK certs) is broken. */
  qday: boolean;
  /** Accept quotes from the simulated TEE (development and demos only). */
  allowSimulated: boolean;
}

const fmt = (t: number) => (t ? new Date(t * 1000).toISOString() : "never");

function digestCheck(r: Receipt): Check {
  const d = bodyDigest(r.body);
  return d === r.digest
    ? { id: "digest", label: "Receipt body matches its digest", status: "pass", basis: "hash", detail: d }
    : { id: "digest", label: "Receipt body matches its digest", status: "fail", basis: "hash", detail: `body hashes to ${d}, receipt claims ${r.digest}` };
}

/**
 * committedPreQday: the chain shows this exact quote hash enrolled before Q-Day.
 * Then its Intel ECDSA signature still means something after Q-Day: it was made
 * when nobody could forge it (the long-term timestamping argument).
 */
function bindingCheck(e: Enrolment, policy: Policy, committedPreQday = false): Check {
  const label = "TDX quote binds this enclave's keys (report_data)";
  let fields;
  try {
    fields = parseTdxQuote(enrolmentQuote(e));
  } catch (err) {
    return { id: "binding", label, status: "fail", basis: "classical", detail: String(err) };
  }
  const expected = toHex(reportDataFor(enrolmentPubkey(e), fromHex(e.classicalPubkey)));
  const okData = fields.reportData === expected && e.reportData === expected;
  const okHash = keccakHex(enrolmentQuote(e)) === e.quoteHash;
  const okMeas = measurementOf(fields) === e.measurement;
  if (!okData || !okHash || !okMeas)
    return { id: "binding", label, status: "fail", basis: "classical", detail: `report_data ${okData}, quote hash ${okHash}, measurement ${okMeas}` };
  if (policy.qday && !committedPreQday)
    return {
      id: "binding",
      label,
      status: "untrusted",
      basis: "classical",
      detail: "The quote is signed by Intel's ECDSA chain. After Q-Day anyone can mint one, and this quote was not committed on-chain before Q-Day, so it proves nothing.",
    };
  if (policy.qday && committedPreQday && !isSimulated(fields))
    return {
      id: "binding",
      label,
      status: "pass",
      basis: "chain",
      detail: "This exact quote was committed on QoreChain before Q-Day, when its Intel ECDSA signature could not be forged. Check its DCAP chain against collateral from that time.",
    };
  if (isSimulated(fields))
    return policy.allowSimulated
      ? { id: "binding", label, status: "warn", basis: "classical", detail: "SIMULATED TEE quote (no TDX hardware). Accepted because the policy allows simulation." }
      : { id: "binding", label, status: "fail", basis: "classical", detail: "Simulated TEE quote, and the policy does not allow simulation." };
  return {
    id: "binding",
    label,
    status: "pass",
    basis: "classical",
    detail: `MRTD ${fields.mrTd.slice(0, 18)}... report_data binds both keys. Verify the quote's DCAP signature chain with Phala's verifier or dcap-qvl.`,
  };
}

/** Today's verifier: digest + ECDSA signature + quote binding. Nothing post-quantum. */
export function verifyClassical(r: Receipt, e: Enrolment): Verdict {
  const checks: Check[] = [digestCheck(r)];
  let sigOk = false;
  try {
    sigOk = p256.verify(fromHex(r.classical.sig), fromHex(r.digest), fromHex(e.classicalPubkey));
  } catch {
    sigOk = false;
  }
  checks.push({
    id: "ecdsa",
    label: "ECDSA P-256 signature from the enclave key",
    status: sigOk ? "pass" : "fail",
    basis: "classical",
    detail: sigOk ? "valid" : "invalid",
  });
  checks.push(bindingCheck(e, { qday: false, allowSimulated: true }));
  return { verifier: "classical", ok: !checks.some((c) => c.status === "fail"), checks };
}

/** The Longproof verifier. Under policy.qday it stays sound with ECDSA assumed broken. */
export async function verifyLongproof(r: Receipt, e: Enrolment, policy: Policy, registry?: RegistryView): Promise<Verdict> {
  const checks: Check[] = [digestCheck(r)];
  const pk = enrolmentPubkey(e);
  const id = enclaveIdOf(pk);

  const idOk = id === e.enclaveId && r.body.enclaveId === id;
  checks.push({
    id: "enclave",
    label: "Receipt names the enrolled enclave",
    status: idOk ? "pass" : "fail",
    basis: "hash",
    detail: idOk ? id : `keccak(pubkey)=${id}, enrolment=${e.enclaveId}, receipt=${r.body.enclaveId}`,
  });

  const measOk = r.body.agent.measurement === e.measurement;
  checks.push({
    id: "measurement",
    label: "Receipt was issued by the enrolled code measurement",
    status: measOk ? "pass" : "fail",
    basis: "hash",
    detail: measOk ? e.measurement : `receipt ${r.body.agent.measurement} != enrolment ${e.measurement}`,
  });

  const popOk = mldsa87.verify(pk, popMessage(id, e.quoteHash, e.measurement), fromB64(e.popSig));
  checks.push({
    id: "pop",
    label: "Enclave proved it holds the ML-DSA-87 key",
    status: popOk ? "pass" : "fail",
    basis: "post-quantum",
    detail: popOk ? "ML-DSA-87 proof of possession valid" : "invalid proof of possession",
  });

  const msg = anchorMessage(id, r.digest);
  const sig = fromB64(r.pq.sig);
  const pqOk = mldsa87.verify(pk, msg, sig);
  checks.push({
    id: "pq-sig",
    label: "ML-DSA-87 signature over the receipt",
    status: pqOk ? "pass" : "fail",
    basis: "post-quantum",
    detail: pqOk ? "valid (FIPS 204, verified locally)" : "invalid: this enclave never signed this receipt",
  });

  if (!registry) {
    checks.push(bindingCheck(e, policy));
    checks.push({
      id: "enrolment",
      label: "Enclave enrolled on-chain before Q-Day",
      status: policy.qday ? "fail" : "skip",
      basis: "chain",
      detail: policy.qday
        ? "No registry given. After Q-Day the quote proves nothing by itself, so without the on-chain enrolment record there is no way to tell a genuine enclave from a forged one."
        : "no registry given",
    });
    return { verifier: "longproof", ok: !checks.some((c) => c.status === "fail"), checks };
  }

  const [qdayAt, rec, anchoredAt] = await Promise.all([registry.qdayAt(), registry.enclave(id), registry.anchoredAt(r.digest)]);
  const recMatches = !!rec && rec.quoteHash.toLowerCase() === e.quoteHash.toLowerCase() && rec.measurement.toLowerCase() === e.measurement.toLowerCase();
  const preQday = !!rec && (!qdayAt || rec.enrolledAt < qdayAt);

  checks.push(bindingCheck(e, policy, recMatches && preQday && !!qdayAt));

  let st: Status = "pass";
  let detail = rec ? `enrolled ${fmt(rec.enrolledAt)} on ${registry.label}` : "";
  if (!rec) {
    st = "fail";
    detail = `not enrolled on ${registry.label}`;
    if (qdayAt) detail += `; enrolment closed at Q-Day (${fmt(qdayAt)}), so it never can be`;
  } else if (!recMatches) {
    st = "fail";
    detail = `on-chain quote hash / measurement differ from this enrolment file (${rec.quoteHash.slice(0, 12)}… vs ${e.quoteHash.slice(0, 12)}…)`;
  } else if (!preQday) {
    st = "fail";
    detail = `enrolled ${fmt(rec.enrolledAt)}, after Q-Day ${fmt(qdayAt)}`;
  } else if (qdayAt) {
    detail += `, before Q-Day (${fmt(qdayAt)}); quote hash and measurement match`;
  } else {
    detail += "; quote hash and measurement match";
  }
  checks.push({ id: "enrolment", label: "Enclave enrolled on-chain before Q-Day", status: st, basis: "chain", detail });

  checks.push({
    id: "anchor",
    label: "Receipt anchored on-chain",
    status: anchoredAt ? "pass" : "warn",
    basis: "chain",
    detail: anchoredAt ? `anchored ${fmt(anchoredAt)} (the contract checked the ML-DSA-87 signature)` : "not anchored yet: valid, but without an on-chain timestamp",
  });

  if (registry.pqcVerify) {
    let chainOk = false;
    try {
      chainOk = await registry.pqcVerify(pk, sig, msg);
    } catch {
      chainOk = false;
    }
    checks.push({
      id: "chain-pqc",
      label: "Registry's pqcVerify agrees",
      status: chainOk ? "pass" : "fail",
      basis: "post-quantum",
      detail: `${registry.label}: ${chainOk ? "pqcVerify returned true" : "pqcVerify rejected the signature"}`,
    });
  }

  return { verifier: "longproof", ok: !checks.some((c) => c.status === "fail"), checks };
}
