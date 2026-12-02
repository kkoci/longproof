# Redeploying the Longproof agent on Phala Cloud (real Intel TDX)

The image is public: `ghcr.io/kkoci/longproof-agent:latest`.

## 1. Deploy
Phala Cloud dashboard → **Deploy** → paste this compose (not the repo's `docker-compose.yml`, whose `${...}` variables the dashboard may not fill in):

```yaml
services:
  agent:
    image: ghcr.io/kkoci/longproof-agent:latest
    restart: unless-stopped
    ports:
      - "8080:8080"
    environment:
      - TEE_MODE=dstack
    volumes:
      - /var/run/dstack.sock:/var/run/dstack.sock
```

Smallest instance (`tdx.small`) is enough. Set a budget cap.

## 2. Get the URL
App page → Instances → **Ingress**. Looks like:
`https://<app-id>-8080.dstack-<region>.phala.network`

Check `<URL>/health` shows `"tee": "dstack"`. Boot can sit on "requesting app keys" for several minutes; the container may already be running, so check the Logs → `dstack-agent-1`.

## 3. Enrol the new enclave
Every redeploy is a **new enclave** (new keys, new enclaveId). Old receipts stay valid; their enclave is already enrolled on-chain.

From `~/longproof` in Ubuntu (Linux Node on PATH):
```sh
export PATH="$HOME/.local/share/longproof-tools/bin:$PATH"
cd ~/longproof/contracts && npm run window open      # EVM window, needs the deployer in contracts/.env
cd ~/longproof && npm run chain -- enrol <URL>       # main registry, enrolment is open
```

## 4. Use it
```sh
curl -X POST <URL>/claims -H 'content-type: application/json' \
  -d '{"claimId":"CLM-3001","policyId":"POL-77","category":"travel","amount":"75.00","description":"Delayed flight"}'
npm run chain -- anchor <URL>
npm run chain -- verify out/receipt-1.json out/enrolment.json
```

## 5. Stop it
Dashboard → Instances → **Power off** (or delete). Evidence from the Dec 2026 run lives in `docs/evidence/tdx/` and `docs/DRILL_LOG_TDX.md`.

## Registries (QoreChain testnet, EVM chain 9800)
- Main (enrolment open): `0xB8143014e4E0ce82C2ed0996572669cf791Aa469`
- TDX drill (Q-Day declared): `0xcA2337456B6C79e32D42F08e409Aa826c9a56551`
- First drill (simulated TEE, Q-Day declared): `0x032Cb56395b79623ed80A45AC51053cF24f7C561`
