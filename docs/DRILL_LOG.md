# Q-Day testnet drill

The local agent used simulated TEE quotes. Registry writes ran on QoreChain testnet (chain 9800).

```text

> longproof@0.1.0 chain
> tsx scripts/chain.ts enrol http://localhost:8080

enrol: success in block 11088922  https://explore.qore.network/tx/0x48a1226badb04e3ecf3b8e5d2af332675b2b9a9b3206186d09aeb4913bfa76a2
enclave 0x3282dc52be4362bd1f79a033909c3461a7f308ee41efe24834a6745cc953738b enrolled

> longproof@0.1.0 chain
> tsx scripts/chain.ts anchor http://localhost:8080

anchor: success in block 11088926  https://explore.qore.network/tx/0xbfb2f6bb7b4297891c0d0165625188ab1d5b8fe1875fa79a1c52c475a9c1a10b
anchor: success in block 11088927  https://explore.qore.network/tx/0x17e3fe33e422263120f8f375f06f43139a44a1c538b7632aa59ad2aaa2161f43
anchored; receipts saved in out/

> longproof@0.1.0 chain
> tsx scripts/chain.ts qday

declareQDay: success in block 11088931  https://explore.qore.network/tx/0x7fe8974a30890e17b599a7130ac659bdf9491dc63d837dc42d9e3d51ca917d5f

> longproof@0.1.0 chain
> tsx scripts/chain.ts attack-a out/receipt-1.json out/enrolment.json

Attack A: anchor digest 0x5000000000000000000000000000000000000000000000000000000000000000 with the genuine receipt's ML-DSA-87 signature
  registry REFUSES: BadPqcSignature

> longproof@0.1.0 chain
> tsx scripts/chain.ts attack-b out/enrolment.json

Attack B: enrol fake enclave 0xc7fa3f3df04f72ef72e9e7b23d23ece32be352ffd75ebeca819b200ed2a3b3f7 claiming measurement 0x84501c308969d606c9d0e3703904c652195f8ab0092188dcdcfccf7e4f7e6b8f
  registry REFUSES: EnrolmentClosed

> longproof@0.1.0 chain
> tsx scripts/chain.ts verify out/receipt-1.json out/enrolment.json --qday


Longproof verifier  [Q-Day mode: ECDSA assumed broken]
  PASS  Receipt body matches its digest  (hash) 0x93c431c2ac80961795a1878c884d3a5482f55778b3e0feda528ae7fe114dbb2e
  PASS  Receipt names the enrolled enclave  (hash) 0x3282dc52be4362bd1f79a033909c3461a7f308ee41efe24834a6745cc953738b
  PASS  Receipt was issued by the enrolled code measurement  (hash) 0x84501c308969d606c9d0e3703904c652195f8ab0092188dcdcfccf7e4f7e6b8f
  PASS  Enclave proved it holds the ML-DSA-87 key  (post-quantum) ML-DSA-87 proof of possession valid
  PASS  ML-DSA-87 signature over the receipt  (post-quantum) valid (FIPS 204, verified locally)
  WARN  TDX quote binds this enclave's keys (report_data)  (classical) SIMULATED TEE quote (no TDX hardware). Accepted because the policy allows simulation.
  PASS  Enclave enrolled on-chain before Q-Day  (chain) enrolled 2026-12-01T13:06:57.000Z on QoreChain testnet 0x032Cb563… (precompile 0x…0a01), before Q-Day (2026-12-01T13:07:10.000Z); quote hash and measurement match
  PASS  Receipt anchored on-chain  (chain) anchored 2026-12-01T13:07:03.000Z (the contract checked the ML-DSA-87 signature)
  PASS  Registry's pqcVerify agrees  (post-quantum) QoreChain testnet 0x032Cb563… (precompile 0x…0a01): pqcVerify returned true
  => ACCEPTED

> longproof@0.1.0 chain
> tsx scripts/chain.ts verify out/receipt-2.json out/enrolment.json --qday


Longproof verifier  [Q-Day mode: ECDSA assumed broken]
  PASS  Receipt body matches its digest  (hash) 0x82bd2a375c58839cb3fb3825d887ac75a864a0e01af9da56277c1b359e0965ca
  PASS  Receipt names the enrolled enclave  (hash) 0x3282dc52be4362bd1f79a033909c3461a7f308ee41efe24834a6745cc953738b
  PASS  Receipt was issued by the enrolled code measurement  (hash) 0x84501c308969d606c9d0e3703904c652195f8ab0092188dcdcfccf7e4f7e6b8f
  PASS  Enclave proved it holds the ML-DSA-87 key  (post-quantum) ML-DSA-87 proof of possession valid
  PASS  ML-DSA-87 signature over the receipt  (post-quantum) valid (FIPS 204, verified locally)
  WARN  TDX quote binds this enclave's keys (report_data)  (classical) SIMULATED TEE quote (no TDX hardware). Accepted because the policy allows simulation.
  PASS  Enclave enrolled on-chain before Q-Day  (chain) enrolled 2026-12-01T13:06:57.000Z on QoreChain testnet 0x032Cb563… (precompile 0x…0a01), before Q-Day (2026-12-01T13:07:10.000Z); quote hash and measurement match
  PASS  Receipt anchored on-chain  (chain) anchored 2026-12-01T13:07:04.000Z (the contract checked the ML-DSA-87 signature)
  PASS  Registry's pqcVerify agrees  (post-quantum) QoreChain testnet 0x032Cb563… (precompile 0x…0a01): pqcVerify returned true
  => ACCEPTED

> longproof@0.1.0 chain
> tsx scripts/chain.ts status

{
  registry: '0x032Cb56395b79623ed80A45AC51053cF24f7C561',
  enclaves: '1',
  receipts: '2',
  qday: '2026-12-01T13:07:10.000Z'
}

```
