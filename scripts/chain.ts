/**
 * Talk to LongproofRegistry on QoreChain testnet.
 *
 *   npm run chain -- check-precompile            send the pinned ML-DSA-87 vector to pqcVerify (read-only)
 *   npm run chain -- status
 *   npm run chain -- enrol  <agent-url | enrolment.json>
 *   npm run chain -- anchor <agent-url>          anchor every receipt the agent has issued
 *   npm run chain -- verify <receipt.json> <enrolment.json> [--qday]
 *   npm run chain -- qday                        steward only: close enrolment for good
 *   npm run chain -- attack-a <receipt.json> <enrolment.json>   try to anchor a rewritten receipt (dry run)
 *   npm run chain -- attack-b <enrolment.json>                   try to enrol a forged enclave (dry run)
 *
 * Env (contracts/.env is read too): PRIVATE_KEY, REGISTRY_ADDRESS, EVM_RPC (optional).
 * Writes need a live EVM window: `cd contracts && npm run window open` first.
 */
import { readFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { createWalletClient, http, type Address, type Hex as VHex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { qorechainTestnet } from "@qorechain/evm";
import { forgeEnclave, fromB64, verifyLongproof, type Enrolment, type Receipt } from "@longproof/core";
import { ChainRegistry, PQC_VERIFY_ABI, PQC_VERIFY_ADDRESS, REGISTRY_ABI, publicClient } from "../shared/chainRegistry.ts";
import { printVerdict } from "./print.ts";

for (const f of ["contracts/.env", ".env"]) if (existsSync(f)) process.loadEnvFile(f);

const [cmd, ...args] = process.argv.slice(2);
const client = publicClient(process.env.EVM_RPC);
const registryAddress = () => {
  const a = process.env.REGISTRY_ADDRESS as Address | undefined;
  if (!a) throw new Error("set REGISTRY_ADDRESS (printed by the deploy script)");
  return a;
};
const wallet = () => {
  const pk = process.env.PRIVATE_KEY as VHex | undefined;
  if (!pk || /^0x0+$/.test(pk)) throw new Error("set PRIVATE_KEY in contracts/.env");
  return createWalletClient({ account: privateKeyToAccount(pk), chain: qorechainTestnet, transport: http(process.env.EVM_RPC) });
};
const hex = (b: Uint8Array) => `0x${Buffer.from(b).toString("hex")}` as VHex;
const explorer = (tx: string) => `${qorechainTestnet.blockExplorers.default.url}/tx/${tx}`;

async function load<T>(src: string): Promise<T> {
  if (/^https?:\/\//.test(src)) return (await fetch(src)).json() as Promise<T>;
  return JSON.parse(readFileSync(src, "utf8"));
}

async function write(functionName: string, fnArgs: unknown[]) {
  const w = wallet();
  const { request } = await client.simulateContract({ account: w.account, address: registryAddress(), abi: REGISTRY_ABI as any, functionName, args: fnArgs });
  const hash = await w.writeContract(request as any);
  const rcpt = await client.waitForTransactionReceipt({ hash });
  console.log(`${functionName}: ${rcpt.status} in block ${rcpt.blockNumber}  ${explorer(hash)}`);
  return { hash, block: Number(rcpt.blockNumber) };
}

switch (cmd) {
  case "check-precompile": {
    const v = JSON.parse(readFileSync("contracts/test/vectors.json", "utf8"));
    const call = (msg: string) =>
      client.readContract({ address: PQC_VERIFY_ADDRESS, abi: PQC_VERIFY_ABI, functionName: "pqcVerify", args: [v.pqPubkey, v.anchorSig, msg as VHex] });
    const good = await call(v.anchorMsg);
    const bad = await call(v.anchorMsg.slice(0, -2) + (v.anchorMsg.endsWith("00") ? "01" : "00"));
    console.log(`pqcVerify(vector)          = ${good}  (want true)`);
    console.log(`pqcVerify(tampered vector) = ${bad}  (want false)`);
    if (good !== true || bad !== false) {
      console.error("MISMATCH: the precompile disagrees with @qorechain/pqc. Do not deploy; check the call encoding.");
      process.exit(1);
    }
    break;
  }
  case "status": {
    const r = new ChainRegistry(registryAddress(), client);
    const [enclaves, receipts, qday] = await Promise.all([
      client.readContract({ address: r.address, abi: REGISTRY_ABI as any, functionName: "enclaveCount" }),
      client.readContract({ address: r.address, abi: REGISTRY_ABI as any, functionName: "receiptCount" }),
      r.qdayAt(),
    ]);
    console.log({ registry: r.address, enclaves: String(enclaves), receipts: String(receipts), qday: qday ? new Date(qday * 1000).toISOString() : "not declared" });
    break;
  }
  case "enrol": {
    const src = args[0];
    const e = await load<Enrolment>(/^https?:/.test(src) ? `${src.replace(/\/$/, "")}/enrolment` : src);
    await write("enrol", [hex(fromB64(e.pqPubkey)), e.quoteHash, e.measurement, hex(fromB64(e.popSig))]);
    console.log(`enclave ${e.enclaveId} enrolled`);
    break;
  }
  case "anchor": {
    const base = args[0].replace(/\/$/, "");
    const e = await load<Enrolment>(`${base}/enrolment`);
    const receipts = await load<Receipt[]>(`${base}/receipts`);
    const r = new ChainRegistry(registryAddress(), client);
    mkdirSync("out", { recursive: true });
    writeFileSync("out/enrolment.json", JSON.stringify(e, null, 2));
    for (const rc of receipts) {
      if (!(await r.anchoredAt(rc.digest))) {
        const { hash, block } = await write("anchor", [hex(fromB64(e.pqPubkey)), rc.digest, hex(fromB64(rc.pq.sig))]);
        rc.anchor = { chainId: qorechainTestnet.id, registry: r.address, txHash: hash, block };
      }
      writeFileSync(`out/receipt-${rc.body.seq}.json`, JSON.stringify(rc, null, 2));
    }
    console.log(`anchored; receipts saved in out/`);
    break;
  }
  case "verify": {
    const [rf, ef] = args;
    const qday = args.includes("--qday");
    const r = new ChainRegistry(registryAddress(), client);
    const v = await verifyLongproof(await load<Receipt>(rf), await load<Enrolment>(ef), { qday, allowSimulated: true }, r);
    printVerdict(v, qday);
    process.exit(v.ok ? 0 : 1);
  }
  case "attack-a":
  case "attack-b": {
    // eth_call only: shows what the contract does with the forgery, spends nothing.
    const e = await load<Enrolment>(cmd === "attack-a" ? args[1] : args[0]);
    let fn: string, fnArgs: unknown[];
    if (cmd === "attack-a") {
      const rc = await load<Receipt>(args[0]);
      const forgedDigest = `0x${"5000".padEnd(64, "0")}` as VHex; // stands in for keccak(rewritten body)
      console.log(`Attack A: anchor digest ${forgedDigest} with the genuine receipt's ML-DSA-87 signature`);
      fn = "anchor";
      fnArgs = [hex(fromB64(e.pqPubkey)), forgedDigest, hex(fromB64(rc.pq.sig))];
    } else {
      const fake = forgeEnclave(e).enrolment;
      console.log(`Attack B: enrol fake enclave ${fake.enclaveId} claiming measurement ${fake.measurement}`);
      fn = "enrol";
      fnArgs = [hex(fromB64(fake.pqPubkey)), fake.quoteHash, fake.measurement, hex(fromB64(fake.popSig))];
    }
    try {
      await client.simulateContract({ account: wallet().account, address: registryAddress(), abi: REGISTRY_ABI as any, functionName: fn, args: fnArgs });
      console.log("  !! the registry would ACCEPT this (expected only for attack-b before Q-Day is declared)");
    } catch (err: any) {
      const name = err?.cause?.data?.errorName ?? err?.shortMessage ?? String(err);
      console.log(`  registry REFUSES: ${name}`);
    }
    break;
  }
  case "qday": {
    await write("declareQDay", []);
    break;
  }
  default:
    console.log(readFileSync(new URL(import.meta.url), "utf8").split("*/")[0]);
}
