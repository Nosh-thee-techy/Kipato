# Protocol specification

This folder holds the specification of Kipato: what the protocol does and why it is safe, written as plain Markdown. Nothing in it is executed or built.

Use it to design a change before writing the circuit or the contract, and to review changes against it. If the code and the spec disagree, one of them is wrong.

## Conventions

- One document per protocol or feature. Add new ones next to it and list them below.
- Each document describes actors, assets, the circuit, the contract, transactions, and the invariants the protocol must keep.
- Keep the spec in step with the code.
- This spec does not invent addresses, contract IDs, keys, or transaction hashes. Those are written down only after a real deploy.

## Documents

- [`kipato.md`](kipato.md): income threshold proofs, the simulated issuer, and on-chain verification.
