import { ConnectButton } from "@rainbow-me/rainbowkit";
import { classifyEvmWindowRejection, evmWindowStatus, qorechainTestnet, type EvmWindowRejection } from "@qorechain/evm";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import type { Address } from "viem";
import { useAccount, useWriteContract } from "wagmi";
import {
  forgeReceipt,
  fromB64,
  fromHex,
  toHex,
  verifyClassical,
  verifyLongproof,
  type Check,
  type Enrolment,
  type Receipt,
  type RegistryView,
  type Verdict,
} from "@longproof/core";
import { ChainRegistry, REGISTRY_ABI } from "../../shared/chainRegistry.ts";
import { TimelineRegistry, type Timeline } from "./registries.ts";

const REGISTRY = (import.meta.env.VITE_REGISTRY_ADDRESS || "") as Address | "";
const AGENT_URL = (import.meta.env.VITE_AGENT_URL || "http://localhost:8080") as string;

const REMEDY: Record<EvmWindowRejection, string> = {
  "no-pqc-key": "This account has no registered ML-DSA-87 key. Register one on the native lane first.",
  "no-window": "No EVM authorisation window is open. Open one on the native lane, then retry.",
  exhausted: "The window has run out of blocks, transactions or value. Open a new one.",
  invalid: "The chain refused the window parameters.",
};

type Scenario = "genuine" | "attackA" | "attackB" | "custom";
const SCENARIOS: { id: Scenario; title: string; blurb: string }[] = [
  { id: "genuine", title: "Genuine receipt", blurb: "The agent approved claim CLM-1042 for 50.00 fUSD inside the TEE." },
  { id: "attackA", title: "Attack A: rewritten", blurb: "Payout changed to 5,000.00 and re-signed with the ECDSA key recovered at Q-Day." },
  { id: "attackB", title: "Attack B: fake enclave", blurb: "A whole new 'enclave' claiming the same code, with a forged TDX quote." },
  { id: "custom", title: "Your own", blurb: "Paste JSON or load from the live agent." },
];

const css = {
  page: { fontFamily: "Inter, system-ui, sans-serif", background: "#0d1210", color: "#e6ece8", minHeight: "100vh" },
  wrap: { maxWidth: 1180, margin: "0 auto", padding: "28px 24px 60px" },
  card: { background: "#141b18", border: "1px solid #243029", borderRadius: 12, padding: 18 },
  mono: { fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace", fontSize: 12 },
  muted: { color: "#8fa39a" },
  btn: { background: "#1f2a25", color: "#e6ece8", border: "1px solid #33443b", borderRadius: 8, padding: "8px 12px", cursor: "pointer", fontSize: 14 },
};
const COLOR: Record<string, string> = { pass: "#4ade80", fail: "#f87171", warn: "#fbbf24", untrusted: "#fbbf24", skip: "#6b7d74" };
const WORD: Record<string, string> = { pass: "PASS", fail: "FAIL", warn: "WARN", untrusted: "VOID", skip: "SKIP" };

async function getJson<T>(url: string): Promise<T> {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  return r.json();
}

function CheckRow({ c }: { c: Check }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "54px 1fr", gap: 10, padding: "8px 0", borderTop: "1px solid #1f2a25" }}>
      <span style={{ ...css.mono, color: COLOR[c.status], fontWeight: 700 }}>{WORD[c.status]}</span>
      <div>
        <div style={{ fontSize: 14 }}>
          {c.label} <span style={{ ...css.muted, fontSize: 11 }}>· {c.basis}</span>
        </div>
        <div style={{ ...css.mono, ...css.muted, wordBreak: "break-all", marginTop: 2 }}>{c.detail}</div>
      </div>
    </div>
  );
}

function VerdictCard({ title, sub, v }: { title: string; sub: string; v?: Verdict }) {
  const ok = v?.ok;
  return (
    <section style={{ ...css.card, borderColor: v ? (ok ? "#2f6b48" : "#7a2f2f") : "#243029" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline" }}>
        <div>
          <h3 style={{ margin: 0 }}>{title}</h3>
          <div style={{ ...css.muted, fontSize: 13 }}>{sub}</div>
        </div>
        {v && <div style={{ fontWeight: 800, fontSize: 20, color: ok ? "#4ade80" : "#f87171" }}>{ok ? "ACCEPTED" : "REJECTED"}</div>}
      </div>
      <div style={{ marginTop: 10 }}>{v ? v.checks.map((c) => <CheckRow key={c.id} c={c} />) : <p style={css.muted}>Load a receipt.</p>}</div>
    </section>
  );
}

function AnchorButton({ receipt, enrolment }: { receipt: Receipt; enrolment: Enrolment }) {
  const { address, isConnected } = useAccount();
  const write = useWriteContract();
  const win = useQuery({
    queryKey: ["evm-window", address],
    queryFn: () => evmWindowStatus({ rest: "/lcd-testnet", address: address! }),
    enabled: import.meta.env.DEV && !!REGISTRY && !!address,
    retry: false,
    refetchInterval: 15_000,
  });
  if (!REGISTRY) return null;
  if (!isConnected) return <p style={css.muted}>Connect QoreX to anchor receipts yourself. Anyone may anchor; only the enclave's ML-DSA-87 signature makes it count.</p>;
  const rejection = write.error ? classifyEvmWindowRejection(write.error) : undefined;
  const hex = (b: Uint8Array) => toHex(b);
  return (
    <div style={{ marginTop: 10 }}>
      {win.isSuccess && (
        <div style={{ ...css.muted, fontSize: 13 }}>
          EVM window: {win.data?.found ? `${win.data.live ? "live" : "not usable"}, ${win.data.remainingTxs.toString()} tx left` : "none (open one with QoreX or `npm run window open`)"}
        </div>
      )}
      <button
        style={{ ...css.btn, marginTop: 8 }}
        disabled={write.isPending}
        onClick={() =>
          write.writeContract({
            address: REGISTRY as Address,
            abi: REGISTRY_ABI as any,
            functionName: "anchor",
            args: [hex(fromB64(enrolment.pqPubkey)), receipt.digest, hex(fromB64(receipt.pq.sig))],
            chainId: qorechainTestnet.id,
          })
        }
      >
        {write.isPending ? "Anchoring…" : "Anchor this receipt on QoreChain (pqcVerify checks it)"}
      </button>
      {write.data && (
        <div style={{ ...css.mono, marginTop: 6 }}>
          sent <a style={{ color: "#7dd3fc" }} href={`${qorechainTestnet.blockExplorers.default.url}/tx/${write.data}`} target="_blank">{write.data}</a>
        </div>
      )}
      {write.error && <div style={{ color: "#f87171", fontSize: 13, marginTop: 6 }}>Refused: {rejection ? REMEDY[rejection] : write.error.message.split("\n")[0]}</div>}
    </div>
  );
}

export function App() {
  // ?scenario=attackA&qday=1 deep links, handy for the demo video.
  const params = new URLSearchParams(location.search);
  const [qday, setQday] = useState(params.get("qday") === "1");
  const [scenario, setScenario] = useState<Scenario>((params.get("scenario") as Scenario) || "genuine");
  const [demo, setDemo] = useState<Record<string, any>>();
  const [receipt, setReceipt] = useState<Receipt>();
  const [enrolment, setEnrolment] = useState<Enrolment>();
  const [paste, setPaste] = useState({ receipt: "", enrolment: "" });
  const [useChain, setUseChain] = useState(false);
  const [verdicts, setVerdicts] = useState<{ classical?: Verdict; longproof?: Verdict; error?: string }>({});

  useEffect(() => {
    const names = ["enrolment", "receipt", "forged-receipt", "fake-enrolment", "fake-receipt", "timeline"];
    const demoDir = `${import.meta.env.BASE_URL}demo/`;
    const required = Promise.all(names.map(async (name) => [name, await getJson(`${demoDir}${name}.json`)]));
    const optionalKey = getJson(`${demoDir}leaked-ecdsa-key.json`).catch(() => undefined);
    Promise.all([required, optionalKey])
      .then(([entries, key]) => setDemo({ ...Object.fromEntries(entries), "leaked-ecdsa-key": key }))
      .catch(() => setDemo({}));
  }, []);

  useEffect(() => {
    if (!demo?.receipt) return;
    if (scenario === "genuine") (setReceipt(demo.receipt), setEnrolment(demo.enrolment));
    if (scenario === "attackA") (setReceipt(demo["forged-receipt"]), setEnrolment(demo.enrolment));
    if (scenario === "attackB") (setReceipt(demo["fake-receipt"]), setEnrolment(demo["fake-enrolment"]));
  }, [scenario, demo]);

  const registry: RegistryView | undefined = useMemo(() => {
    if (useChain && REGISTRY) return new ChainRegistry(REGISTRY as Address);
    if (demo?.timeline) return new TimelineRegistry(demo.timeline as Timeline, qday);
    return undefined;
  }, [useChain, demo, qday]);

  useEffect(() => {
    if (!receipt || !enrolment) return setVerdicts({});
    let live = true;
    (async () => {
      try {
        const classical = verifyClassical(receipt, enrolment);
        const longproof = await verifyLongproof(receipt, enrolment, { qday, allowSimulated: true }, registry);
        if (live) setVerdicts({ classical, longproof });
      } catch (e) {
        if (live) setVerdicts({ error: String((e as Error).message ?? e) });
      }
    })();
    return () => {
      live = false;
    };
  }, [receipt, enrolment, qday, registry]);

  const forgeLive = () => {
    if (!receipt || !demo?.["leaked-ecdsa-key"]) return;
    const amount = prompt("Rewrite the payout to:", "5000.00") ?? "5000.00";
    const f = forgeReceipt(receipt, fromHex(demo["leaked-ecdsa-key"].secretKey), (b) => ({ ...b, decision: { ...(b.decision as object), payout: amount } }));
    setScenario("custom");
    setReceipt(f);
  };

  const loadAgent = async () => {
    try {
      const e = await getJson<Enrolment>(`${AGENT_URL}/enrolment`);
      const rs = await getJson<Receipt[]>(`${AGENT_URL}/receipts`);
      if (!rs.length) throw new Error("the agent has issued no receipts yet (POST /claims)");
      setScenario("custom");
      setEnrolment(e);
      setReceipt(rs[rs.length - 1]);
    } catch (e) {
      setVerdicts({ error: `Agent: ${(e as Error).message}` });
    }
  };

  const loadPaste = () => {
    try {
      setReceipt(JSON.parse(paste.receipt));
      setEnrolment(JSON.parse(paste.enrolment));
    } catch (e) {
      setVerdicts({ error: `JSON: ${(e as Error).message}` });
    }
  };

  const decision = receipt?.body.decision as any;

  return (
    <div style={css.page}>
      <div style={css.wrap}>
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 16, flexWrap: "wrap" }}>
          <div>
            <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: -0.5 }}>
              Longproof <span style={{ color: "#c08a4b" }}>·</span> <span style={{ fontWeight: 500, color: "#b9c7bf" }}>AI agent receipts that survive Q-Day</span>
            </div>
            <div style={{ ...css.muted, marginTop: 4, maxWidth: 760 }}>
              TEE agents prove their decisions with ECDSA: Intel's TDX quotes and the receipts they sign. After Q-Day, all of it can be forged. Longproof binds an ML-DSA-87 key to the enclave
              once, before Q-Day, on QoreChain, and every later decision is signed with it and checked by QoreChain's pqcVerify precompile.
            </div>
          </div>
          <ConnectButton />
        </header>

        <div style={{ display: "flex", gap: 10, marginTop: 22, flexWrap: "wrap", alignItems: "center" }}>
          {SCENARIOS.map((s) => (
            <button key={s.id} onClick={() => setScenario(s.id)} style={{ ...css.btn, background: scenario === s.id ? "#2b3a32" : "#1a221e", borderColor: scenario === s.id ? "#c08a4b" : "#33443b" }}>
              {s.title}
            </button>
          ))}
          <span style={{ flex: 1 }} />
          <label style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", padding: "8px 12px", borderRadius: 8, background: qday ? "#3a2412" : "#1a221e", border: `1px solid ${qday ? "#c08a4b" : "#33443b"}` }}>
            <input type="checkbox" checked={qday} onChange={(e) => setQday(e.target.checked)} />
            <b>Q-Day mode</b> <span style={css.muted}>ECDSA is broken</span>
          </label>
        </div>
        <p style={{ ...css.muted, margin: "10px 2px 0" }}>{SCENARIOS.find((s) => s.id === scenario)?.blurb}</p>

        {scenario === "custom" && (
          <section style={{ ...css.card, marginTop: 14 }}>
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
              <button style={css.btn} onClick={loadAgent}>Load latest from agent ({AGENT_URL})</button>
              <button style={css.btn} onClick={loadPaste}>Verify pasted JSON</button>
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, marginTop: 10 }}>
              <textarea placeholder="receipt.json" value={paste.receipt} onChange={(e) => setPaste({ ...paste, receipt: e.target.value })} style={{ ...css.mono, height: 110, background: "#0d1210", color: "#e6ece8", border: "1px solid #33443b", borderRadius: 8 }} />
              <textarea placeholder="enrolment.json" value={paste.enrolment} onChange={(e) => setPaste({ ...paste, enrolment: e.target.value })} style={{ ...css.mono, height: 110, background: "#0d1210", color: "#e6ece8", border: "1px solid #33443b", borderRadius: 8 }} />
            </div>
          </section>
        )}

        {receipt && (
          <section style={{ ...css.card, marginTop: 14, display: "grid", gridTemplateColumns: "1fr auto", gap: 16, alignItems: "center" }}>
            <div>
              <div style={css.muted}>Receipt #{receipt.body.seq} · {receipt.body.agent.name} · {receipt.body.agent.model}</div>
              <div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>
                {decision?.claimId}: {decision?.approve ? "approved" : "declined"} · payout <span style={{ color: "#c08a4b" }}>{decision?.payout} {decision?.currency}</span>
              </div>
              <div style={{ ...css.mono, ...css.muted, marginTop: 4 }}>digest {receipt.digest}</div>
              <div style={{ ...css.mono, ...css.muted }}>enclave {receipt.body.enclaveId}</div>
              {enrolment && <AnchorButton receipt={receipt} enrolment={enrolment} />}
            </div>
            <div style={{ display: "grid", gap: 8 }}>
              {demo?.["leaked-ecdsa-key"] && <button style={css.btn} onClick={forgeLive}>Forge it with the leaked ECDSA key</button>}
              {REGISTRY && (
                <label style={{ ...css.muted, fontSize: 13 }}>
                  <input type="checkbox" checked={useChain} onChange={(e) => setUseChain(e.target.checked)} /> read registry from QoreChain testnet
                </label>
              )}
              <div style={{ ...css.muted, fontSize: 12 }}>Registry: {registry?.label ?? "none"}</div>
            </div>
          </section>
        )}

        {verdicts.error && <p style={{ color: "#f87171" }}>{verdicts.error}</p>}

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginTop: 16 }}>
          <VerdictCard title="Today's verifier" sub="digest + ECDSA signature + TDX quote" v={verdicts.classical} />
          <VerdictCard title="Longproof verifier" sub="ML-DSA-87 + on-chain enrolment before Q-Day + pqcVerify" v={verdicts.longproof} />
        </div>

        <footer style={{ ...css.muted, fontSize: 12, marginTop: 28 }}>
          Apache-2.0 · Built for #BuildBeforeQDay on QoreChain testnet ({qorechainTestnet.id}) · VOID = rests on classical crypto, which Q-Day mode treats as broken.
        </footer>
      </div>
    </div>
  );
}
