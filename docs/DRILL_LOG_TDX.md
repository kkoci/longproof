# Intel TDX Q-Day testnet drill

Agent: real Intel TDX on Phala dstack-0.6.5. QoreChain testnet chain ID 9800.

```text

> @longproof/contracts@0.1.0 window
> tsx --env-file=.env scripts/window.ts open

opened: 4526B26DB459E45A952527827DC765A58E06B9802F7F2399BF1D9455E7DBD2A9
window: 600 blocks, 5 txs, 3750000 uqor (value plus fees)
Opening advanced the account's nonce; deploy now.

> @longproof/contracts@0.1.0 deploy:testnet
> forge script script/Deploy.s.sol --rpc-url qorechain_testnet --broadcast

No files changed, compilation skipped
Script ran successfully.

== Return ==
reg: contract LongproofRegistry 0xcA2337456B6C79e32D42F08e409Aa826c9a56551

== Logs ==
  LongproofRegistry deployed at 0xcA2337456B6C79e32D42F08e409Aa826c9a56551

## Setting up 1 EVM.

==========================

Chain 9800

Estimated gas price: 200.000000001 gwei

Estimated total gas used for script: 874885

Estimated amount required: 0.174977000000874885 ETH

==========================


==========================

ONCHAIN EXECUTION COMPLETE & SUCCESSFUL.

Transactions saved to: /home/kkoci/longproof/contracts/broadcast/Deploy.s.sol/9800/run-latest.json

Sensitive values saved to: /home/kkoci/longproof/contracts/cache/Deploy.s.sol/9800/run-latest.json


> longproof@0.1.0 chain
> tsx scripts/chain.ts enrol https://81e3d792484394ae0b3ebdcf2b5ca0138ecfe00b-8080.dstack-pha1-prod9.phala.network

enrol: success in block 11160087  https://explore.qore.network/tx/0x82f778881b32aa34a4647ef8f097f0fa33da0ab7603ebd7daa63ef43b4fd7322
enclave 0x2da078c786e6dd77e1824acf7b70a848e78751052a311f54d89aef42f156a729 enrolled

> longproof@0.1.0 chain
> tsx scripts/chain.ts anchor https://81e3d792484394ae0b3ebdcf2b5ca0138ecfe00b-8080.dstack-pha1-prod9.phala.network

anchor: success in block 11160092  https://explore.qore.network/tx/0xc6e853b239425483fa09cb6be89031eaa8a259eaff51cae998938bee08b28dde
anchor: success in block 11160094  https://explore.qore.network/tx/0x31c0d2b942813a8100d1a4dbbdc0d2e1f10f5291aa5ca3f1cd66deed567aab07
anchored; receipts saved in out/

> longproof@0.1.0 chain
> tsx scripts/chain.ts qday

declareQDay: success in block 11160098  https://explore.qore.network/tx/0xc05edca0888ea4bb17c6b6e01873546a4b0102e7fdfe2cbc20390aaf19d6a4c2

> longproof@0.1.0 chain
> tsx scripts/chain.ts attack-a out/receipt-1.json out/enrolment.json

Attack A: anchor digest 0x5000000000000000000000000000000000000000000000000000000000000000 with the genuine receipt's ML-DSA-87 signature
  registry REFUSES: BadPqcSignature

> longproof@0.1.0 chain
> tsx scripts/chain.ts attack-b out/enrolment.json

Attack B: enrol fake enclave 0x22e6a93a782ff04ae015755305a89d83ec23b4f3d42d45bc778ffe71635da8d9 claiming measurement 0xd727366ce05da17dbeef864973b5ece19d8bdc5c7c23d294695910eacc1efc38
  registry REFUSES: EnrolmentClosed

> longproof@0.1.0 chain
> tsx scripts/chain.ts verify out/receipt-1.json out/enrolment.json --qday


Longproof verifier  [Q-Day mode: ECDSA assumed broken]
  PASS  Receipt body matches its digest  (hash) 0x2c40039d463cb0899a919c395d2d7306fe1b5179ea532e46e191d815b7cdda66
  PASS  Receipt names the enrolled enclave  (hash) 0x2da078c786e6dd77e1824acf7b70a848e78751052a311f54d89aef42f156a729
  PASS  Receipt was issued by the enrolled code measurement  (hash) 0xd727366ce05da17dbeef864973b5ece19d8bdc5c7c23d294695910eacc1efc38
  PASS  Enclave proved it holds the ML-DSA-87 key  (post-quantum) ML-DSA-87 proof of possession valid
  PASS  ML-DSA-87 signature over the receipt  (post-quantum) valid (FIPS 204, verified locally)
  PASS  TDX quote binds this enclave's keys (report_data)  (chain) This exact quote was committed on QoreChain before Q-Day, when its Intel ECDSA signature could not be forged. Check its DCAP chain against collateral from that time.
  PASS  Enclave enrolled on-chain before Q-Day  (chain) enrolled 2026-12-02T18:00:24.000Z on QoreChain testnet 0xcA233745… (precompile 0x…0a01), before Q-Day (2026-12-02T18:00:40.000Z); quote hash and measurement match
  PASS  Receipt anchored on-chain  (chain) anchored 2026-12-02T18:00:31.000Z (the contract checked the ML-DSA-87 signature)
  PASS  Registry's pqcVerify agrees  (post-quantum) QoreChain testnet 0xcA233745… (precompile 0x…0a01): pqcVerify returned true
  => ACCEPTED

> longproof@0.1.0 chain
> tsx scripts/chain.ts verify out/receipt-2.json out/enrolment.json --qday


Longproof verifier  [Q-Day mode: ECDSA assumed broken]
  PASS  Receipt body matches its digest  (hash) 0xe93bb8e814437ca75152e65a39242f40498d198b3d1b955ca2fe8f6653c530a6
  PASS  Receipt names the enrolled enclave  (hash) 0x2da078c786e6dd77e1824acf7b70a848e78751052a311f54d89aef42f156a729
  PASS  Receipt was issued by the enrolled code measurement  (hash) 0xd727366ce05da17dbeef864973b5ece19d8bdc5c7c23d294695910eacc1efc38
  PASS  Enclave proved it holds the ML-DSA-87 key  (post-quantum) ML-DSA-87 proof of possession valid
  PASS  ML-DSA-87 signature over the receipt  (post-quantum) valid (FIPS 204, verified locally)
  PASS  TDX quote binds this enclave's keys (report_data)  (chain) This exact quote was committed on QoreChain before Q-Day, when its Intel ECDSA signature could not be forged. Check its DCAP chain against collateral from that time.
  PASS  Enclave enrolled on-chain before Q-Day  (chain) enrolled 2026-12-02T18:00:24.000Z on QoreChain testnet 0xcA233745… (precompile 0x…0a01), before Q-Day (2026-12-02T18:00:40.000Z); quote hash and measurement match
  PASS  Receipt anchored on-chain  (chain) anchored 2026-12-02T18:00:34.000Z (the contract checked the ML-DSA-87 signature)
  PASS  Registry's pqcVerify agrees  (post-quantum) QoreChain testnet 0xcA233745… (precompile 0x…0a01): pqcVerify returned true
  => ACCEPTED

> longproof@0.1.0 chain
> tsx scripts/chain.ts status

{
  registry: '0xcA2337456B6C79e32D42F08e409Aa826c9a56551',
  enclaves: '1',
  receipts: '2',
  qday: '2026-12-02T18:00:40.000Z'
}

```
