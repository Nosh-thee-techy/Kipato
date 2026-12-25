# Kipato

Prove what you earn, without showing everything.

Kipato lets a freelancer, creative or gig worker prove "I earn at least KES X a month" without handing over an M-Pesa statement. A verifier checks the claim on Stellar.

Read [`PRODUCT.md`](PRODUCT.md) first. The build order is in [`BUILD_PLAN.md`](BUILD_PLAN.md). The protocol intent is in [`spec/kipato.md`](spec/kipato.md). Unknowns resolved before the circuit are in [`docs/UNKNOWNS.md`](docs/UNKNOWNS.md).

## Status on 25 Dec 2026

A toy Noir UltraHonk proof verified on Stellar testnet. The real income circuit is the gate for 26 Dec.

The toy verifier contract ID is `CDTXK3AIOZDDWTW6VOJJTZFOETNBHC6PPOTOVDHY7TVA4KHEW55OU43H`. The valid proof transaction is `5884dfb0b03e456e9802b6cc1b014ecc78af02dfd65b6b82eace5b7a8d03aa8c`. Details are in [`docs/TESTNET.md`](docs/TESTNET.md).

This toy contract only checks the smoke-test circuit. It is not the income-proof contract.

The issuer, when it exists, is **simulated**.

To rebuild the toy proof on this repo: compile with Noir 1.0.0, then run `node scripts/prove-toy.mjs`. Native `bb` 6.1.0 is pinned, but this machine proves with the matching WASM backend because the native binary crashes here.

## What is mocked

- The issuer is simulated. It will sign monthly totals it is given. It does not see a real M-Pesa statement.
- Sample statements in `samples/` are invented.
- Testnet only.

## Honest limits

See `PRODUCT.md`. This is not a credit score. The statement is meant to stay on the device. Demand and willingness to pay are unproven.

## Credit

The statement-parsing idea is adapted from the author's earlier project, Mshahara, and rewritten here. No code is copied from that project.
