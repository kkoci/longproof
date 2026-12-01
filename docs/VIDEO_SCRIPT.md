# Demo video (max 3:00)

Record at 1280×720 or larger. Have open: terminal (big font), the verifier app, the explorer.
Deep links: `http://localhost:5173/?scenario=genuine`, `?scenario=attackA&qday=1`, `?scenario=attackB&qday=1`.

| Time | Screen | Say (roughly) |
|---|---|---|
| 0:00–0:20 | App header | "AI agents in TEEs prove their decisions with Intel TDX quotes and ECDSA signatures. Those receipts get disputed years later. On Q-Day every one of them becomes forgeable. Longproof makes them survive." |
| 0:20–0:45 | Terminal: agent logs on Phala (TEE mode: dstack, enclaveId), `curl POST /claims` | "This claims agent runs in a TDX enclave on Phala. At boot it generates an ML-DSA-87 key inside the enclave and binds it into the TDX quote. It just approved a 50 fUSD payout and signed the receipt post-quantum." |
| 0:45–1:10 | `npm run chain -- enrol`, `anchor`; explorer tx | "We enrol the enclave on QoreChain. QoreChain's pqcVerify precompile checks its proof of possession. Then we anchor the receipt: the contract only accepts it because pqcVerify accepts the ML-DSA-87 signature." Show the `window open` hybrid-signed tx. |
| 1:10–1:25 | App, genuine, connect QoreX | "Both verifiers accept the genuine receipt." |
| 1:25–1:55 | App: Q-Day mode on, then "Forge it with the leaked ECDSA key" | "Now Q-Day. The attacker recovers the ECDSA key and rewrites the payout to 5,000. Today's verifier: accepted. Longproof: rejected. There's no ML-DSA signature for this receipt, and the precompile refuses it." |
| 1:55–2:20 | App: Attack B, then terminal `npm run chain -- attack-b` on the drill registry | "Bigger attack: a whole fake enclave with the same code measurement and a forged quote. Today's verifier can't tell. Longproof can: enrolment closed at Q-Day, and the registry itself refuses it." |
| 2:20–2:40 | App: genuine with Q-Day on | "And the genuine receipt still verifies after Q-Day. Its trust now rests on ML-DSA-87 and an on-chain record made while Intel's signatures were still unforgeable." |
| 2:40–3:00 | README | "Open source, Apache-2.0. Next: gate enrolment with a ZK DCAP proof, and plug Longproof into DealProof's negotiation receipts. Longproof: decisions that outlive their cryptography." |

If Phala isn't live: say "running in simulated TEE mode" over the 0:20 shot. Don't hide it.
