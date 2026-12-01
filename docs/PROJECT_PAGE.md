# Project page copy (build.qorechain.io/projects/new)

**Name:** Longproof

**Category:** Quantum Pass
**Special awards:** tick AI-native (AI_USAGE.md is in the repo). Country: United Kingdom (Europe).

**Description (short):**
AI agent receipts that survive Q-Day. TEE agents prove their decisions with Intel TDX quotes and ECDSA, and all of that becomes forgeable on Q-Day. Longproof binds an ML-DSA-87 key into the enclave's TDX quote, enrols it on QoreChain before Q-Day, and signs every decision post-quantum. QoreChain's pqcVerify precompile checks each enrolment and anchor. After Q-Day, rewritten receipts and fake enclaves are rejected, and genuine receipts still verify.

**How it's made:**
- `LongproofRegistry.sol` on QoreChain testnet EVM: `enrol()` and `anchor()` both call the `pqcVerify` precompile (0x…0a01) on ML-DSA-87 signatures (2,592-byte keys, 4,627-byte signatures). `declareQDay()` closes enrolment for good; enclaves enrolled before it keep working.
- Claims-payout agent in an Intel TDX CVM on Phala Cloud (dstack). It generates its ML-DSA-87 key inside the enclave and binds it in TDX `report_data`.
- Off-chain verifier in TypeScript (`@qorechain/pqc`), running in the browser with a side-by-side "today's verifier vs Longproof" view and a Q-Day mode. Two real attacks: a rewritten receipt re-signed with the recovered ECDSA key, and a fake enclave with a forged quote.
- Scaffolded with create-qorechain-dapp (foundry + viem-wagmi), QoreX via RainbowKit, EVM window opened by a hybrid-signed native tx.
- 22 tests: Foundry tests pin byte-identical messages between Solidity and TypeScript using real ML-DSA-87 vectors.

**Kits / features to tick (only what's in the code):** create-qorechain-dapp, @qorechain/sdk, @qorechain/evm, @qorechain/pqc, QoreX (RainbowKit), EVM window, pqcVerify precompile, hybrid-signed transactions.

**Testnet addresses:** deployer qor1… / 0x…, registry 0x…, drill registry 0x…
