# Kipato

A worker proves "every one of the last N months I received at least T shillings" without revealing the monthly amounts, the counterparties, or the statement. A verifier pays a small USDC fee and checks the proof on Stellar. This document is the statement of intent. It does not invent addresses, contract IDs, or transaction hashes.

The issuer in this version is **simulated**. It signs the monthly totals it is given. It does not see an M-Pesa statement.

## Actors

- **Worker.** Holds a statement on their own device. Creates or uses a Stellar wallet. Asks the issuer to sign monthly totals. Builds, or asks the prover to build, a threshold proof.
- **Verifier.** A landlord, SACCO, lender, or their agent. Chooses a threshold, a month count, and a challenge. Pays for a check. Reads pass or fail.
- **Simulated issuer.** Signs a Poseidon2 commitment to the worker's monthly totals with an ECDSA secp256k1 key. Labelled simulated everywhere.
- **Prover.** Sees monthly totals and the issuer signature. Never sees the raw statement. Builds a Noir UltraHonk proof.
- **Income-proof contract.** Holds the trusted issuer list, checks nonce and expiry, calls the UltraHonk verifier, records the receipt.
- **UltraHonk verifier contract.** Nethermind `rs-soroban-ultrahonk` 0.2.0-beta.1, ZK flavour. Checks the proof against the verification key fixed at deploy.

## Money

Income amounts inside the circuit and the contract are **whole shillings**, stored as integers. Statement parsing may keep cents as integers. Display may show grouped shillings. No floats.

The check fee is USDC on Stellar testnet, paid over x402 to a classic G-account. The fee amount is configurable. The agent's spending cap lives in agent code, not on chain.

## Statement

The raw statement never leaves the worker's device. The parser reads date, money in, and money out for each row, then groups incoming amounts by calendar month. Parsing is tested only on synthetic samples.

## Signed summary

For months `m_1 … m_k` with whole-shilling incomes `a_1 … a_k`:

1. The worker, or the prover acting on totals the worker chose to send, builds a Poseidon2 commitment for each month.
2. The simulated issuer signs the ordered list of commitments, the worker wallet, and the month identifiers.
3. The signature is ECDSA secp256k1.

The signed summary is not itself a threshold proof. It can be reused to prove different thresholds until it expires, if the product later adds expiry on the summary. In this version the proof carries its own expiry.

## Circuit

Private inputs: monthly amounts, issuer signature, any salts or blinding used in the commitment.

Public inputs, in this order:

1. Worker wallet, split into two 128-bit field elements
2. Threshold `T` in whole shillings
3. Month count `N`
4. First month identifier as `YYYYMM`
5. Issuer id, the Poseidon2 digest of the issuer public key
6. Challenge nonce, split into two 128-bit field elements
7. Expiry, as a unix timestamp

The circuit checks:

- The issuer signature verifies over the commitments of the private amounts.
- There are exactly `N` months.
- The months are consecutive calendar months ending at the claimed last month, or otherwise consecutive as encoded by the first-month public input.
- Every amount is a whole number and `a_i >= T`.
- The public wallet, nonce, and expiry are bound into the proof so a proof cannot be reused or lent.

The circuit does not see the statement, names, phone numbers, or counterparties.

## Contract

The income-proof contract stores:

- Admin
- Trusted issuer public keys
- UltraHonk verifier contract ID
- Used challenge nonces

`verify` takes the proof bytes and the public inputs. It rejects when:

- The issuer is not on the trusted list
- The nonce was already used
- The proof is expired
- The wallet in the public inputs is not the wallet the verifier asked about, if the caller supplies one
- The UltraHonk verifier rejects the proof

On success it marks the nonce used and emits an event. The Stellar transaction hash is the receipt.

The UltraHonk verifier alone does not prevent replay. The income-proof contract must.

## Invariants

1. A verifier who only sees the public inputs and the receipt learns pass or fail, the threshold, the month count, the issuer, the wallet, the nonce, and the expiry. They do not learn monthly amounts.
2. A proof bound to wallet A and nonce R cannot be accepted for wallet B or for a second use of R.
3. An expired proof is rejected even if the cryptography is otherwise valid.
4. An untrusted issuer is rejected even if the proof verifies against that issuer's key.
5. Amounts in the circuit, the contract, and the API are integers. No floats.
6. The simulated issuer is labelled simulated in the app, the API, and the README.
7. No address, contract ID, key, or transaction hash is written down until it exists.
8. The raw statement is not an input to the issuer, the prover, or the chain.

## Fallback

If the Noir circuit and the contract cannot verify a real income proof together, the fallback is: a verifier service checks the proof off chain and the contract stores only that service's signed result. If that happens, the README must say so plainly. The fallback is not the plan.

## Out of scope for this version

Credit scores, USSD, mainnet, real Safaricom issuance, and paying a C-address over x402.
