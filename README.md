# Longproof

[![Built on QoreChain](https://build.qorechain.io/badge/longproof.svg)](https://build.qorechain.io/p/longproof)

**AI agent receipts that survive Q-Day.** Post-quantum-durable attestation receipts for AI agents running in TEEs, enrolled and anchored on QoreChain, with every acceptance checked by QoreChain's `pqcVerify` precompile.

Built for [#BuildBeforeQDay](https://build.qorechain.io) · Category: **Quantum Pass** · Apache-2.0

| | |
|---|---|
| Registry (QoreChain testnet, EVM 9800) | `0xB8143014e4E0ce82C2ed0996572669cf791Aa469` |
| Q-Day drill registry (Q-Day declared 2026-12-02 18:00:40 UTC) | `0xcA2337456B6C79e32D42F08e409Aa826c9a56551` |
| Deployer / steward | `qor1vsfzz7ln494kk67jpmat2kfqt8pyxmg27zk8n7` · `0x6412217Bf3a96B6b6BD20EFAb5592059c2436d0A` |
| Hybrid-signed native tx (EVM window open) | `EFDD2239BA1071E957024E833E421C79752AB6F1C63BDBD09EE42B209BF7F7AF` |
| Agent (real Intel TDX on Phala dstack-0.6.5) | Stopped after the drill; evidence in [docs/evidence/tdx](docs/evidence/tdx); redeploy with [docs/PHALA_DEPLOY.md](docs/PHALA_DEPLOY.md) |
| Verifier app | [Open the Longproof verifier](https://kkoci.github.io/longproof/?scenario=genuine) |
| Demo video | `[TODO_VIDEO_URL](https://youtu.be/yCVjTwASjYA)` |

The live claims agent issued Intel TDX quotes on Phala. Enrolment, receipt anchoring and Q-Day ran on QoreChain testnet. See the [TDX drill log](docs/DRILL_LOG_TDX.md), [main and drill evidence](docs/evidence/tdx), and [transaction hashes](docs/evidence/tdx/transactions.json).

## The problem

AI agents increasingly run inside TEEs (Intel TDX on Phala, dstack and others) so they can prove *what code made a decision*. That proof is a TDX quote, signed by Intel's ECDSA certificate chain, plus receipts the agent signs with an ECDSA key.

Those receipts are meant to last: an insurance payout, a job offer, a procurement award can be disputed years later. On Q-Day all of it becomes forgeable. Whoever recovers the keys can rewrite "approved 50.00" to "approved 5,000.00", re-sign it, and even mint a quote for a fake enclave that claims the same code. Today's verifiers accept both.

## How Longproof works

```
          inside the TEE (Intel TDX, Phala Cloud)                    QoreChain testnet
 ┌───────────────────────────────────────────────┐        ┌──────────────────────────────────┐
 │ boot: generate ML-DSA-87 + ECDSA keys          │        │ LongproofRegistry                 │
 │ report_data = SHA-512(domain‖pqKey‖ecdsaKey)   │ enrol  │  enrol(): pqcVerify(proof of      │
 │ TDX quote over report_data ────────────────────┼───────▶│   possession), store quote hash,  │
 │                                                │        │   measurement, timestamp          │
 │ each decision → receipt                        │ anchor │  anchor(): pqcVerify(receipt sig) │
 │   digest = keccak(canonical body)              ├───────▶│   → timestamp                     │
 │   ML-DSA-87 sig over TAG‖enclaveId‖digest      │        │  declareQDay(): enrolment closes  │
 └───────────────────────────────────────────────┘        └──────────────────────────────────┘
```

1. **Enrol once, before Q-Day.** The enclave generates an ML-DSA-87 key inside the TD and binds it into the TDX quote's `report_data`. The registry stores the quote hash, code measurement and time, after QoreChain's `pqcVerify` precompile checks the key's proof of possession.
2. **Sign every decision post-quantum.** Each receipt (input hash, decision, code measurement, hash link to the previous receipt) is signed with ML-DSA-87.
3. **Anchor on-chain.** `anchor()` only accepts a digest whose ML-DSA-87 signature `pqcVerify` accepts. Anyone can submit; only the enclave's signature makes it count.
4. **Q-Day.** Enrolment closes for good: once TDX quotes can be forged, no new enclave can be trusted. Enclaves enrolled before it keep working, because their trust now rests on ML-DSA-87 plus an on-chain record made while Intel's signatures were still unforgeable (the same argument as long-term archive timestamping).

### What the verifier checks

| Check | Basis | Survives Q-Day |
|---|---|---|
| Body matches digest | hash | yes |
| Receipt names the enrolled enclave and code measurement | hash | yes |
| ML-DSA-87 proof of possession and receipt signature | post-quantum | yes |
| `pqcVerify` precompile agrees | post-quantum, on-chain | yes |
| Enrolled on-chain before Q-Day, quote hash matches | chain | yes |
| TDX quote binds the keys | ECDSA | only if committed on-chain before Q-Day |
| ECDSA receipt signature | ECDSA | no (what today's verifiers rely on) |

## Q-Day demo

```sh
npm install
npm run demo:qday
```

Offline, no chain or TEE needed. It enrols an agent, issues a receipt, declares Q-Day, then runs two attacks with the "recovered" ECDSA key (we cannot run Shor, so the attacker is handed the key):

- **Attack A**: rewrite the payout 50.00 → 5,000.00 and re-sign with ECDSA. Today's verifier: ACCEPTED. Longproof: REJECTED (no ML-DSA-87 signature; `pqcVerify` refuses).
- **Attack B**: mint a whole fake enclave with the victim's code measurement and a forged quote. Today's verifier: ACCEPTED. Longproof: REJECTED (enrolment closed at Q-Day). The registry itself refuses to enrol it.
- The genuine receipt still verifies after Q-Day.

The same scenarios, on the deployed registry: `npm run chain -- attack-a ...` / `attack-b ...`, and in the web verifier (`npm run app`, then Q-Day mode).

## Run it

Requirements: Node 20+, Foundry.

```sh
npm install
npm test                      # 11 core tests + 11 Foundry tests

npm run agent                 # claims agent on :8080 (TEE_MODE=auto: real TDX on Phala, simulated elsewhere)
curl -X POST localhost:8080/claims -H 'content-type: application/json' \
  -d '{"claimId":"CLM-1042","policyId":"POL-77","category":"travel","amount":"75.00","description":"Delayed flight"}'

npm run app                   # verifier at http://localhost:5173, QoreX via RainbowKit
```

### Deploy to QoreChain testnet

```sh
cd contracts && cp .env.example .env     # PRIVATE_KEY + QORE_MNEMONIC or QORE_PQC_RECOVERY_CODE
npm install
npm run window register                  # once: ML-DSA-87 key on the native lane
npm run window open                      # hybrid-signed native tx: opens the EVM window
cd .. && npm run chain -- check-precompile   # pinned vector through pqcVerify: must print true / false
cd contracts && npm run deploy:testnet   # prints the registry address → REGISTRY_ADDRESS in contracts/.env
cd .. && npm run chain -- enrol  http://<agent>:8080
npm run chain -- anchor http://<agent>:8080
npm run chain -- verify out/receipt-1.json out/enrolment.json [--qday]
```

### Agent on Phala Cloud (real Intel TDX)

Follow the [Phala deployment runbook](docs/PHALA_DEPLOY.md) to redeploy the agent.

`Dockerfile` + `docker-compose.yml`. The agent asks the dstack guest agent (`/var/run/dstack.sock`) for a quote over its `report_data`. Keys are generated in the TD and never leave it, so a restart is a new enclave with a new enrolment.

## Threat model and limits

- **Assumed after Q-Day:** ECDSA/secp256k1/P-256 signatures, including Intel's PCK chain and TDX quotes, can be forged. Hashes (Keccak-256, SHA-2) and ML-DSA-87 hold.
- **Enrolment is the one classical step.** The registry does not verify the DCAP quote chain on-chain (QoreChain has no DCAP verifier yet). Verifiers check the quote off-chain (Phala's verifier, `dcap-qvl`) against the quote hash committed at enrolment. A gate on enrolment (attestation oracle or ZK DCAP proof) is the next step.
- **Q-Day is declared by a steward**, whose only power is closing enrolment. A real deployment would use a fixed cutoff or governance. Writing to the EVM lane on QoreChain needs an EVM window opened by a hybrid-signed native message, so even the steward's ECDSA key cannot act alone.
- **TEE compromise** (side channels, a malicious host on bad TCB) is out of scope. It is a TEE problem, not a Q-Day one.
- **Anchoring transactions** ride the EVM lane, but a receipt's validity never depends on who sent the transaction, only on `pqcVerify`.
- The live testnet drill used Intel TDX quotes from Phala dstack-0.6.5. The offline demo uses clearly marked simulated quotes (version `0xffff`), which require a verifier policy that allows simulation.

## Layout

```
core/        receipts, enrolment, verifier, TDX quote parsing, Q-Day attacker models (TypeScript, tests)
contracts/   LongproofRegistry.sol + Foundry tests (pinned ML-DSA-87 vectors), deploy script, EVM window helper
agent/       claims-payout agent: HTTP service that issues receipts from inside the TEE
app/         verifier web app: QoreX connect, side-by-side classical vs Longproof verdicts, Q-Day mode
scripts/     chain CLI (enrol / anchor / verify / attacks / precompile check), offline Q-Day demo
shared/      viem adapter for the deployed registry
```

## Credits

- Scaffolded with `create-qorechain-dapp` (templates `foundry` and `viem-wagmi`, Apache-2.0, © QoreChain); `contracts/scripts/window.ts` and the wagmi/QoreX setup come from those templates.
- `@qorechain/pqc` (FIPS 204 ML-DSA, on `@noble/post-quantum`), `@qorechain/sdk`, `@qorechain/evm`, `@qorechain/qorex-rainbowkit`.
- `pqcVerify` usage follows Build Before Q-Day Workshop 2 (`QDayVault`).
- `@noble/hashes`, `@noble/curves`, `viem`, `wagmi`, RainbowKit, React, Vite, `forge-std`, `@phala/dstack-sdk`.
- Background: TEE-attested agent negotiation from [DealProof](https://github.com/kkoci) (IC3 Shape Rotator 2026). Longproof is its "after" layer: evidence that outlives the cryptography it was signed with.

See [AI_USAGE.md](AI_USAGE.md) for how this was built.

## Licence

Apache-2.0. See [LICENSE](LICENSE).
