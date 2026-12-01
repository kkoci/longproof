import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LocalRegistry,
  canonicalize,
  createEnrolment,
  enrolmentPubkey,
  forgeEnclave,
  forgeReceipt,
  fromB64,
  generateEnclaveKeys,
  issueReceipt,
  simulatedQuoteProvider,
  verifyClassical,
  verifyLongproof,
  buildQuote,
  type Policy,
  type QuoteProvider,
} from "../src/index.ts";

const SIM: Policy = { qday: false, allowSimulated: true };
const QDAY: Policy = { qday: true, allowSimulated: true };

async function setup() {
  let now = 1_764_000_000;
  const clock = () => now;
  const reg = new LocalRegistry(clock);
  const keys = generateEnclaveKeys();
  const enrolment = await createEnrolment(keys, simulatedQuoteProvider("claims-agent@test"));
  reg.enrol(enrolmentPubkey(enrolment), enrolment.quoteHash, enrolment.measurement, fromB64(enrolment.popSig));
  now += 60;
  const receipt = issueReceipt({
    keys,
    enrolment,
    seq: 1,
    prev: null,
    agent: { name: "claims-agent", model: "rules-v1" },
    input: { claimId: "CLM-1042", amount: "50.00" },
    decision: { claimId: "CLM-1042", approve: true, payout: "50.00", currency: "fUSD" },
  });
  reg.anchor(enrolmentPubkey(enrolment), receipt.digest, fromB64(receipt.pq.sig));
  now += 60;
  return { reg, keys, enrolment, receipt, tick: (s: number) => (now += s) };
}

const failed = (v: { checks: { id: string; status: string }[] }) => v.checks.filter((c) => c.status === "fail").map((c) => c.id);

test("canonical JSON is key-order independent", () => {
  assert.equal(canonicalize({ b: 1, a: [true, null, "x"] }), canonicalize({ a: [true, null, "x"], b: 1 }));
  assert.throws(() => canonicalize({ x: 2 ** 60 }));
});

test("genuine receipt verifies under both verifiers before Q-Day", async () => {
  const { reg, enrolment, receipt } = await setup();
  assert.equal(verifyClassical(receipt, enrolment).ok, true);
  const v = await verifyLongproof(receipt, enrolment, SIM, reg);
  assert.equal(v.ok, true, JSON.stringify(failed(v)));
  assert.equal(v.checks.find((c) => c.id === "anchor")?.status, "pass");
  assert.equal(v.checks.find((c) => c.id === "chain-pqc")?.status, "pass");
});

test("tampering without re-signing is caught by both", async () => {
  const { reg, enrolment, receipt } = await setup();
  const t = structuredClone(receipt);
  (t.body.decision as any).payout = "5000.00";
  assert.equal(verifyClassical(t, enrolment).ok, false);
  assert.deepEqual(failed(await verifyLongproof(t, enrolment, SIM, reg)), ["digest"]);
});

test("Q-Day: receipt rewritten and re-signed with the recovered ECDSA key", async () => {
  const { reg, keys, enrolment, receipt } = await setup();
  reg.declareQDay();
  const forged = forgeReceipt(receipt, keys.classical.secretKey, (b) => ({ ...b, decision: { ...(b.decision as object), payout: "5000.00" } }));
  assert.equal(verifyClassical(forged, enrolment).ok, true, "classical verifier is fooled");
  const v = await verifyLongproof(forged, enrolment, QDAY, reg);
  assert.equal(v.ok, false);
  assert.ok(failed(v).includes("pq-sig"));
  assert.ok(failed(v).includes("chain-pqc"));
  assert.throws(() => reg.anchor(enrolmentPubkey(enrolment), forged.digest, fromB64(forged.pq.sig)), /bad PQC signature/);
});

test("Q-Day: attacker mints a whole fake enclave with the victim's measurement", async () => {
  const { reg, enrolment } = await setup();
  reg.declareQDay();
  const fake = forgeEnclave(enrolment);
  assert.equal(fake.enrolment.measurement, enrolment.measurement, "fake claims the same code");
  const fakeReceipt = issueReceipt({
    keys: fake.keys,
    enrolment: fake.enrolment,
    seq: 1,
    prev: null,
    agent: { name: "claims-agent", model: "rules-v1" },
    input: { claimId: "CLM-9999" },
    decision: { claimId: "CLM-9999", approve: true, payout: "5000.00", currency: "fUSD" },
  });
  assert.equal(verifyClassical(fakeReceipt, fake.enrolment).ok, true, "classical verifier is fooled");
  assert.throws(
    () => reg.enrol(enrolmentPubkey(fake.enrolment), fake.enrolment.quoteHash, fake.enrolment.measurement, fromB64(fake.enrolment.popSig)),
    /enrolment closed/,
  );
  const v = await verifyLongproof(fakeReceipt, fake.enrolment, QDAY, reg);
  assert.deepEqual(failed(v), ["enrolment"]);
});

test("Q-Day: the genuine receipt still verifies", async () => {
  const { reg, enrolment, receipt } = await setup();
  reg.declareQDay();
  const v = await verifyLongproof(receipt, enrolment, QDAY, reg);
  assert.equal(v.ok, true, JSON.stringify(failed(v)));
  assert.equal(v.checks.find((c) => c.id === "binding")?.status, "warn"); // simulated TEE
});

test("Q-Day: a TDX quote committed on-chain before Q-Day still counts; an uncommitted one is void", async () => {
  let now = 1_764_000_000;
  const reg = new LocalRegistry(() => now);
  const keys = generateEnclaveKeys();
  const tdxLike: QuoteProvider = async (rd) => ({
    type: "tdx",
    quote: buildQuote({ version: 4, teeType: 0x81, mrTd: new Uint8Array(48).fill(1), rtmr: [0, 1, 2, 3].map((i) => new Uint8Array(48).fill(i)), reportData: rd }),
  });
  const e = await createEnrolment(keys, tdxLike);
  reg.enrol(enrolmentPubkey(e), e.quoteHash, e.measurement, fromB64(e.popSig));
  const r = issueReceipt({ keys, enrolment: e, seq: 1, prev: null, agent: { name: "a", model: "m" }, input: {}, decision: {} });
  now += 100;
  reg.declareQDay();
  const v = await verifyLongproof(r, e, { qday: true, allowSimulated: false }, reg);
  assert.equal(v.ok, true, JSON.stringify(failed(v)));
  assert.equal(v.checks.find((c) => c.id === "binding")?.status, "pass");
  // Same keys, but the enrolment file carries a different quote than the one on-chain.
  const swapped = { ...e, quoteHash: "0x" + "ab".repeat(32) } as typeof e;
  const v2 = await verifyLongproof(r, swapped, { qday: true, allowSimulated: false }, reg);
  assert.ok(failed(v2).includes("enrolment"));
});

test("Q-Day without the chain record: cannot tell genuine from forged, so reject", async () => {
  const { enrolment, receipt } = await setup();
  const v = await verifyLongproof(receipt, enrolment, QDAY);
  assert.deepEqual(failed(v), ["enrolment"]);
});

test("simulated quotes are rejected unless the policy allows them", async () => {
  const { reg, enrolment, receipt } = await setup();
  const v = await verifyLongproof(receipt, enrolment, { qday: false, allowSimulated: false }, reg);
  assert.deepEqual(failed(v), ["binding"]);
});

test("receipt from a different enclave is rejected", async () => {
  const { reg, receipt } = await setup();
  const other = await createEnrolment(generateEnclaveKeys(), simulatedQuoteProvider("claims-agent@test"));
  const v = await verifyLongproof(receipt, other, SIM, reg);
  assert.ok(failed(v).includes("enclave"));
});

test("receipts form a hash chain", async () => {
  const { keys, enrolment, receipt } = await setup();
  const next = issueReceipt({ keys, enrolment, seq: 2, prev: receipt.digest, agent: { name: "claims-agent", model: "rules-v1" }, input: {}, decision: { approve: false } });
  assert.equal(next.body.prev, receipt.digest);
  assert.notEqual(next.digest, receipt.digest);
});
