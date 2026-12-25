# Kipato

Prove what you earn, without showing everything.

Kipato lets a freelancer, creative or gig worker prove "I earn at least KES X a month" without handing over an M-Pesa statement. A verifier checks the claim on Stellar.

Read [`PRODUCT.md`](PRODUCT.md) first. The build order is in [`BUILD_PLAN.md`](BUILD_PLAN.md). The protocol intent is in [`spec/kipato.md`](spec/kipato.md). Unknowns are in [`docs/UNKNOWNS.md`](docs/UNKNOWNS.md). Testnet IDs are in [`docs/TESTNET.md`](docs/TESTNET.md).

## What a judge can run

```bash
npm install
npm run setup
npm run deploy
npm start
```

Then open `http://127.0.0.1:5173`.

In another terminal, with the API already running:

```bash
npm run demo
```

`npm run demo` screens the three synthetic applicants. On 25 Dec 2026 it printed two passes, one fail, and the Stellar receipt hashes for the passes.

Setup writes secrets to `.env`. Deploy writes contract IDs to `.env` only after the transactions succeed.

## Contract IDs

These IDs exist on Stellar testnet:

| Contract | ID |
| --- | --- |
| Income UltraHonk verifier | `CDJ344AB6IEBUUWVW5MQR6HYSY26SY7QQ3CYFHFPPS7IHONOWKRKWFIT` |
| Income-proof contract | `CADPCX247LOXNLQCUHSINDASBFVGIAEUZP2KCWPLXTSRRTDCUAPUNVKS` |
| Toy verifier, smoke test only | `CDTXK3AIOZDDWTW6VOJJTZFOETNBHC6PPOTOVDHY7TVA4KHEW55OU43H` |

A valid Chebet proof transaction is `fc1b7df8d0636b18dead6d92ac06d5021be623bb49df7a4fb0db7c23ff4386bb`.

## How the demo works

1. The worker page parses a statement in the browser. The raw statement is not uploaded.
2. The worker asks the **simulated** issuer to sign monthly totals.
3. The prover builds a Noir UltraHonk proof that every month meets the threshold.
4. The verifier page submits that proof to the income-proof contract.
5. The agent page screens three applicants in rule-based mode. It pays over x402 when the agent and payee accounts hold testnet USDC.

## Environment

Copy is not required after `npm run setup`. The important names are:

- `ISSUER_SECRET` — simulated issuer secp256k1 key, hex
- `DEPLOYER_SECRET`, `ADMIN_SECRET`, `AGENT_SECRET`, `PAYEE_SECRET`
- `PAYEE_PUBLIC` — classic G-account that receives the check fee
- `CONTRACT_ID` — income-proof contract
- `VERIFIER_CONTRACT_ID` — UltraHonk verifier for the income circuit
- `FACILITATOR_URL` — `https://x402.org/facilitator`
- `PRICE_USD` — check fee, default `0.01`

Getting testnet USDC from the Circle faucet is a manual step for the agent and payee accounts.

## What is mocked

- The issuer is **simulated**. It signs the monthly totals it is given. It does not see a real M-Pesa statement.
- Sample statements in `samples/` are invented.
- Testnet only.
- Native Barretenberg 6.1.0 crashes on this machine. Proving uses the matching WASM backend.

## Honest limits

See `PRODUCT.md`. This is not a credit score. The statement is meant to stay on the device. The proving service sees monthly totals, never the raw statement. Demand and willingness to pay are unproven. x402 payment hashes are not recorded yet because the faucet USDC had not arrived.

## Credit

The statement-parsing idea is adapted from the author's earlier project, Mshahara, and rewritten here. No code is copied from that project.
