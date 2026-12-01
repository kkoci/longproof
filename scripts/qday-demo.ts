/**
 * The Q-Day story in one command, offline (no chain, no TEE needed):
 *   npm run demo:qday
 *
 * 1. An agent enclave enrols its ML-DSA-87 key and issues a payout receipt.
 * 2. Q-Day: the attacker recovers the ECDSA keys (modelled; we cannot run Shor).
 * 3. Attack A: rewrite the receipt (50 -> 5000) and re-sign it with ECDSA.
 * 4. Attack B: mint a fake enclave claiming the same code, with a forged quote.
 * Today's verifier accepts both forgeries. Longproof rejects both and still
 * accepts the genuine receipt.
 *
 * Also writes app/public/demo/*.json so the verifier app can replay it.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import {
  LocalRegistry,
  createEnrolment,
  enrolmentPubkey,
  forgeEnclave,
  forgeReceipt,
  fromB64,
  generateEnclaveKeys,
  issueReceipt,
  simulatedQuoteProvider,
  toHex,
  verifyClassical,
  verifyLongproof,
} from "@longproof/core";
import { printVerdict } from "./print.ts";

const say = (s: string) => console.log(`\n\x1b[36m▸ ${s}\x1b[0m`);
let now = Math.floor(Date.UTC(2026, 11, 1, 12) / 1000);
const reg = new LocalRegistry(() => now);

say("Agent boots inside the TEE, generates ML-DSA-87 + ECDSA keys, binds both in TDX report_data");
const keys = generateEnclaveKeys();
const enrolment = await createEnrolment(keys, simulatedQuoteProvider("longproof-claims-agent@0.1.0"));
reg.enrol(enrolmentPubkey(enrolment), enrolment.quoteHash, enrolment.measurement, fromB64(enrolment.popSig));
console.log(`  enclave ${enrolment.enclaveId} enrolled on the registry`);

now += 3600;
say("Agent approves claim CLM-1042: payout 50.00 fUSD. Receipt signed with ML-DSA-87 and anchored");
const receipt = issueReceipt({
  keys,
  enrolment,
  seq: 1,
  prev: null,
  agent: { name: "longproof-claims-agent", model: "rules-v1" },
  input: { claimId: "CLM-1042", policyId: "POL-77", category: "travel", amount: "75.00", description: "Delayed flight, hotel night" },
  inputSummary: "travel claim CLM-1042 for 75.00 fUSD",
  decision: { claimId: "CLM-1042", approve: true, payout: "50.00", currency: "fUSD", reasons: ["deductible 25.00 applied"] },
});
reg.anchor(enrolmentPubkey(enrolment), receipt.digest, fromB64(receipt.pq.sig));
printVerdict(verifyClassical(receipt, enrolment), false);
printVerdict(await verifyLongproof(receipt, enrolment, { qday: false, allowSimulated: true }, reg), false);

now += 86400 * 365 * 8;
say("Years later: Q-Day. ECDSA keys can be recovered from public keys. Registry closes enrolment");
reg.declareQDay();

say("Attack A: rewrite the receipt to 5000.00 and re-sign it with the recovered ECDSA key");
const forged = forgeReceipt(receipt, keys.classical.secretKey, (b) => ({
  ...b,
  decision: { ...(b.decision as object), payout: "5000.00" },
}));
printVerdict(verifyClassical(forged, enrolment), true);
printVerdict(await verifyLongproof(forged, enrolment, { qday: true, allowSimulated: true }, reg), true);

say("Attack B: mint a fake enclave with the same code measurement and a forged quote");
const fake = forgeEnclave(enrolment);
const fakeReceipt = issueReceipt({
  keys: fake.keys,
  enrolment: fake.enrolment,
  seq: 1,
  prev: null,
  agent: { name: "longproof-claims-agent", model: "rules-v1" },
  input: { claimId: "CLM-9999" },
  inputSummary: "travel claim CLM-9999",
  decision: { claimId: "CLM-9999", approve: true, payout: "5000.00", currency: "fUSD", reasons: [] },
});
try {
  reg.enrol(enrolmentPubkey(fake.enrolment), fake.enrolment.quoteHash, fake.enrolment.measurement, fromB64(fake.enrolment.popSig));
} catch (e) {
  console.log(`  registry: ${(e as Error).message}`);
}
printVerdict(verifyClassical(fakeReceipt, fake.enrolment), true);
printVerdict(await verifyLongproof(fakeReceipt, fake.enrolment, { qday: true, allowSimulated: true }, reg), true);

say("And the genuine receipt, after Q-Day");
printVerdict(await verifyLongproof(receipt, enrolment, { qday: true, allowSimulated: true }, reg), true);

// Bundle for the verifier app's offline demo mode.
const dir = new URL("../app/public/demo/", import.meta.url);
mkdirSync(dir, { recursive: true });
const timeline = {
  note: "Offline demo timeline (unix seconds), mirroring what LongproofRegistry records on-chain.",
  qdayAt: await reg.qdayAt(),
  enrolled: { [enrolment.enclaveId]: await reg.enclave(enrolment.enclaveId) },
  anchored: { [receipt.digest]: await reg.anchoredAt(receipt.digest) },
};
const files: Record<string, unknown> = {
  "enrolment.json": enrolment,
  "receipt.json": receipt,
  "forged-receipt.json": forged,
  "fake-enrolment.json": fake.enrolment,
  "fake-receipt.json": fakeReceipt,
  "timeline.json": timeline,
  // Demo only: lets the app re-run Attack A in the browser. Stands in for Shor.
  "leaked-ecdsa-key.json": { note: "DEMO ONLY. Stands in for a key recovered by Shor's algorithm.", secretKey: toHex(keys.classical.secretKey) },
};
for (const [name, body] of Object.entries(files)) writeFileSync(new URL(name, dir), JSON.stringify(body, null, 2));
console.log(`\nwrote app/public/demo/ (${Object.keys(files).length} files)`);
