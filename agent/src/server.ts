import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { mkdirSync, writeFileSync } from "node:fs";
import { createEnrolment, generateEnclaveKeys, issueReceipt, type Receipt } from "@longproof/core";
import { decide, validateClaim } from "./decide.ts";
import { quoteProvider } from "./tee.ts";

const PORT = Number(process.env.PORT ?? 8080);
const DATA = process.env.DATA_DIR ?? "./data";
const AGENT = { name: "longproof-claims-agent", version: "0.1.0" };

// Keys are born here and never leave this process. In a Phala CVM that means
// they never leave the TD: a restart is a new enclave with a new enrolment.
const keys = generateEnclaveKeys();
const tee = quoteProvider(`${AGENT.name}@${AGENT.version}`);
const enrolment = await createEnrolment(keys, tee.provider);
const receipts: Receipt[] = [];

mkdirSync(DATA, { recursive: true });
writeFileSync(`${DATA}/enrolment.json`, JSON.stringify(enrolment, null, 2));
console.log(`[longproof] TEE mode: ${tee.mode}`);
console.log(`[longproof] enclaveId ${enrolment.enclaveId}`);
console.log(`[longproof] measurement ${enrolment.measurement}`);

function send(res: ServerResponse, code: number, body: unknown) {
  res.writeHead(code, {
    "content-type": "application/json",
    "access-control-allow-origin": "*",
    "access-control-allow-headers": "content-type",
  });
  res.end(JSON.stringify(body, null, 2));
}

async function readJson(req: IncomingMessage): Promise<any> {
  let raw = "";
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 64_000) throw new Error("body too large");
  }
  return JSON.parse(raw || "{}");
}

createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? "/", "http://x");
    if (req.method === "OPTIONS") return send(res, 204, {});
    if (req.method === "GET" && url.pathname === "/health") return send(res, 200, { ok: true, tee: tee.mode, enclaveId: enrolment.enclaveId, receipts: receipts.length });
    if (req.method === "GET" && url.pathname === "/enrolment") return send(res, 200, enrolment);
    if (req.method === "GET" && url.pathname === "/receipts") return send(res, 200, receipts);
    if (req.method === "GET" && url.pathname.startsWith("/receipts/")) {
      const r = receipts.find((x) => x.digest === url.pathname.slice("/receipts/".length));
      return r ? send(res, 200, r) : send(res, 404, { error: "not found" });
    }
    if (req.method === "POST" && url.pathname === "/claims") {
      const claim = validateClaim(await readJson(req));
      const { decision, model } = await decide(claim);
      const prev = receipts.at(-1);
      const receipt = issueReceipt({
        keys,
        enrolment,
        seq: receipts.length + 1,
        prev: prev?.digest ?? null,
        agent: { name: AGENT.name, model },
        input: claim,
        inputSummary: `${claim.category} claim ${claim.claimId} for ${claim.amount} fUSD`,
        decision,
      });
      receipts.push(receipt);
      writeFileSync(`${DATA}/receipt-${receipt.body.seq}.json`, JSON.stringify(receipt, null, 2));
      return send(res, 201, receipt);
    }
    send(res, 404, { error: "not found" });
  } catch (err) {
    send(res, 400, { error: String((err as Error).message ?? err) });
  }
}).listen(PORT, () => console.log(`[longproof] agent listening on :${PORT}`));
