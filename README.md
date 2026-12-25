# Kipato

Prove what you earn, without showing everything.

Kipato lets a freelancer, creative or gig worker prove "I earn at least KES X a month" without handing over an M-Pesa statement. A verifier checks the claim on Stellar.

Read [`PRODUCT.md`](PRODUCT.md) first. The build order is in [`BUILD_PLAN.md`](BUILD_PLAN.md). The protocol intent is in [`spec/kipato.md`](spec/kipato.md). Unknowns resolved before the circuit are in [`docs/UNKNOWNS.md`](docs/UNKNOWNS.md).

## Status on 25 Dec 2026

Today's target is a toy Noir proof verified on Stellar testnet. The real income circuit is the gate for 26 Dec.

The issuer, when it exists, is **simulated**. Contract IDs are written here only after deploy.

## What is mocked

- The issuer is simulated. It will sign monthly totals it is given. It does not see a real M-Pesa statement.
- Sample statements in `samples/` are invented.
- Testnet only.

## Honest limits

See `PRODUCT.md`. This is not a credit score. The statement is meant to stay on the device. Demand and willingness to pay are unproven.

## Credit

The statement-parsing idea is adapted from the author's earlier project, Mshahara, and rewritten here. No code is copied from that project.
