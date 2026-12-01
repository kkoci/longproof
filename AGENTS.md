# AGENTS.md: handoff to Codex

You are finishing **Longproof** for the QoreChain *Build Before Q-Day* hackathon.
**Hard deadline: Wed 2 Dec 2026, 23:59 UTC (= 23:59 UK).** The project page locks then. There is no submit button.
Owner: Khrystian Koci (GitHub `kkoci`). He approves anything involving keys, money or publishing.

The code is written and tested (core 11/11, Foundry 11/11, app builds). Your job is the parts that need his machine, the network and his accounts: testnet deployment, the TEE agent on Phala, GitHub. **Do not redesign or add features.** Fix only what blocks the steps below, and log every change in `AI_USAGE.md` → "Codex log".

## Rules

- Never commit `.env`, `contracts/.env`, `app/.env`, mnemonics, private keys or recovery codes. Check `git status` before every commit.
- Never print a secret to the terminal or put one in a file outside the `.env` files. Ask Khrystian to paste secrets into `.env` himself.
- Commit small and often with clear messages. Commits made during the fest are checked.
- Category is **Quantum Pass**. Its checks: create-qorechain-dapp used, QoreX connected, deployed on testnet, at least one hybrid-signed transaction.
- If a step fails twice the same way, stop and report. Don't loop.

## Steps (tick them off in order)

### 0. Sanity (10 min)
```sh
npm install
npm run test:core
cd contracts && forge test -vv && cd ..
npm run demo:qday
```
All green? Continue. `contracts/lib/forge-std` is vendored. If it's missing: `cd contracts && npm run forge-std`.

### 1. GitHub (15 min)
- `git init`, create **public** repo `kkoci/longproof` (`gh repo create kkoci/longproof --public --source . --push`), Apache-2.0 LICENSE is already in.
- Commit author must be Khrystian's GitHub identity.
- Tell Khrystian: install the **QoreChain Build GitHub App** on the repo from https://build.qorechain.io/me.

### 2. Testnet account and EVM window (30 min)
- `cd contracts && cp .env.example .env && npm install`. Khrystian fills `PRIVATE_KEY` plus `QORE_MNEMONIC` (or `QORE_PQC_RECOVERY_CODE`).
- Preferred: the account he registered for the hackathon (`qor1g4uymt220mzm3eymfgy065nu8ywdjhexdwzuup` / `0x45784dad4a7ec5b8e49b4a08fd527c391cd95f26`). Its PQC key was registered by QoreX, so run `npm run window status` first. If it says "registered, but NOT this key", don't fight it: create a fresh deployer (`cast wallet new`), fund it at https://dashboard.qorechain.io/faucet, and set `QORE_PQC_RECOVERY_CODE` from `npm run window recovery-code`.
- `npm run window register` (once), then `npm run window open`. **Save the tx hash: that is the hybrid-signed transaction.** Verify it:
  `curl -s https://api-testnet.qore.host/cosmos/tx/v1beta1/txs/<HASH> | jq '.tx_response.events[] | select(.type=="pqc_hybrid_verify")'` → `status: verified`.
- A window allows 5 EVM txs. Open a new one when it runs out.

### 3. Precompile check (5 min). Do not skip.
```sh
npm run chain -- check-precompile
```
Must print `true` for the vector and `false` for the tampered one. If not, the call encoding differs from what the chain expects. Read `workshop-2/01-qday-vault/src/QDayVault.sol` in https://github.com/qorechain/build-before-qday and compare the `pqcVerify` interface. Fix `contracts/src/LongproofRegistry.sol` and `shared/chainRegistry.ts`, rerun the Foundry tests, report. **Do not deploy until this passes.**

### 4. Deploy two registries (15 min)
```sh
cd contracts && npm run deploy:testnet   # main registry: enrolment stays open
npm run deploy:testnet                   # drill registry: Q-Day gets declared on this one
```
Put the main one in `contracts/.env` as `REGISTRY_ADDRESS=`. Note both in README.

### 5. Agent on Phala Cloud (real TDX). Timebox 3 hours.
- `docker build -t ghcr.io/kkoci/longproof-agent:latest .` and push (Khrystian logs in to GHCR).
- Create a CVM on Phala Cloud with `docker-compose.yml` (dashboard, or `npx phala cvms create`). Khrystian may need to approve credits.
- `curl <url>/health` must show `"tee": "dstack"`. `curl <url>/enrolment | jq .quote.type` must give `"tdx"`.
- Optional: put the quote hex into https://proof.t16z.com to show it verifies.
- **If Phala isn't working by the timebox:** run `npm run agent` locally (simulated TEE) and say so plainly in README and the video. Don't let this sink the deadline.

### 6. Main registry: enrol, issue, anchor (20 min)
```sh
AGENT=<agent url>
curl -X POST $AGENT/claims -H 'content-type: application/json' -d '{"claimId":"CLM-1042","policyId":"POL-77","category":"travel","amount":"75.00","description":"Delayed flight, hotel night"}'
curl -X POST $AGENT/claims -H 'content-type: application/json' -d '{"claimId":"CLM-1043","policyId":"POL-77","category":"device","amount":"2200.00","description":"Cracked laptop screen"}'
npm run chain -- enrol  $AGENT
npm run chain -- anchor $AGENT          # writes out/receipt-*.json with tx hashes
npm run chain -- verify out/receipt-1.json out/enrolment.json
```

### 7. Drill registry: the Q-Day run (15 min)
Set `REGISTRY_ADDRESS` to the **drill** registry, then:
```sh
npm run chain -- enrol  $AGENT
npm run chain -- anchor $AGENT
npm run chain -- qday
npm run chain -- attack-a out/receipt-1.json out/enrolment.json   # expect: REFUSES BadPqcSignature
npm run chain -- attack-b out/enrolment.json                      # expect: REFUSES EnrolmentClosed
npm run chain -- verify out/receipt-1.json out/enrolment.json --qday   # expect: ACCEPTED
```
Save the terminal output to `docs/DRILL_LOG.md` (no secrets).

### 8. App (20 min)
`cp app/.env.example app/.env`, set `VITE_REGISTRY_ADDRESS` (drill registry for the video) and `VITE_AGENT_URL`, then `npm run app`. Connect QoreX on testnet. Click through all four scenarios with Q-Day on and off. Optional, only if time allows: deploy `app/dist` to GitHub Pages and link it in README.

### 9. Finish (by Wed 20:00 UK)
- Fill every `TODO_` in README.md. Append the Codex log to AI_USAGE.md. Commit and push.
- Optional cover image: `docs/cover.png` (1200×675) is already there.
- Hand Khrystian `docs/PROJECT_PAGE.md` (copy for the project page) and `docs/VIDEO_SCRIPT.md`. He records the video and fills in the page: repo link, video, testnet addresses, category Quantum Pass, AI-native ticked, country UK.
