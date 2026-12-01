# QoreX / Build Before Q-Day: brief (v4, 1 Dec 2026)

**Verdict: GO. Submit Longproof in Quantum Pass.** The code is built and tested. What's left is deployment (Codex), the video and the project page (you).

## Deadline
**Wed 2 Dec, 23:59 UTC = 23:59 UK.** No submit button: the project page locks at the deadline and that version is judged.
Checks 3–5 Dec · finalist change requests get 48h · judging 6–15 Dec · winners 16 Dec · People's Choice voting 6–15 Dec.

## What gets you disqualified or failed at checks
- Repo not public on GitHub, no MIT/Apache-2.0 LICENSE file, no README, libraries/templates not credited.
- No video (max 3 min), no testnet address on the page, no in-fest commits (install the QoreChain Build GitHub App).
- Copied project. Multiple accounts.

## Why Quantum Pass, not PQ AI Agents
- **PQ AI Agents** (55 entries, 2 prizes) requires scoped EVM windows, spending limits, smart-account rules and authenticated messaging. That's 2 days of commodity wrapper that 50 other teams already built.
- **Protocol Builders** needs a team of 2 or more. You're solo, so it's out.
- **Quantum Pass** (83 entries, mostly counters, dice and readiness certificates) only needs: create-qorechain-dapp, QoreX connected, deployed on testnet, one hybrid-signed tx. Longproof does all four. The top 10 by jury score get $150; 20 × $50 go to a public draw among the other passing projects.
- Out of all 289 projects, **none mention TEE**. A real TDX agent with on-chain post-quantum verification will stand out among Quantum Pass entries.

## Stackable prizes
| Prize | Condition | Our odds |
|---|---|---|
| Quantum Pass top 10 | $150 | good |
| Quantum Pass draw | $50, if not top 10 | ~1 in 3 |
| **Best AI-Native** | $500, tick AI-native + AI_USAGE.md | real: Claude + Codex workflow, documented |
| Top-Quality | $250, score ≥70 and no other prize | fallback |
| Regional (Europe) | $200, no other prize | fallback |
| People's Choice | community vote | push it on X |

## What Longproof is (one paragraph)
The "after" layer of DealProof. An agent in an Intel TDX enclave generates an ML-DSA-87 key, binds it into the quote, and enrols it on QoreChain before Q-Day. Every decision is signed with ML-DSA-87 and anchored. The contract checks each signature with QoreChain's `pqcVerify` precompile. After Q-Day, a receipt rewritten with the recovered ECDSA key is rejected, a fake enclave with a forged quote is rejected, and genuine receipts still verify. Today's verifiers accept both forgeries.

## Status
- Done: core (11 tests), `LongproofRegistry.sol` (11 Foundry tests, byte-parity with real ML-DSA-87 vectors), TEE agent, chain CLI with on-chain attack dry runs, verifier app (QoreX), offline Q-Day demo, README, AI_USAGE, video script, project-page copy, cover image.
- Codex (AGENTS.md): GitHub, EVM window (= the hybrid-signed tx), **precompile check before deploying**, deploy 2 registries, Phala agent (3h timebox, then sim), enrol/anchor, Q-Day drill.
- You: approve keys and credits, record the video, fill in the project page.

## Plan (UK time)
- **Tue 1 Dec, from wake-up:** Codex steps 0–4 (about 1.5h). Phala (step 5, 3h max). Steps 6–8 (about 1h). Goal: everything on-chain by Tue evening.
- **Wed 2 Dec morning:** record the video from docs/VIDEO_SCRIPT.md. One take is fine; 3 minutes max.
- **Wed afternoon:** fill in the project page from docs/PROJECT_PAGE.md. Post on X with #BuildBeforeQDay.
- **Wed 20:00:** everything filled in. After that, buffer only.
- **Thu onwards:** back to Sayso (9 Dec).

## Risks
1. **pqcVerify encoding differs from Workshop 2's interface.** Caught by `check-precompile` before deploying; the fix is small.
2. **The QoreX-registered key doesn't match the SDK's derivation.** Use a fresh deployer account (AGENTS.md step 2).
3. **Phala eats the day.** Hard 3h timebox, then simulated mode, stated openly in the video.
