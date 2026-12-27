# Unknowns resolved before the real circuit

Checked on 25 Dec 2026, then again on 27 Dec 2026. The first pass could not open DoraHacks (the site returned a bot check). On 27 Dec 2026 the Official Rules, Details and Resources tabs for Stellar Hacks: Full Orbit were read. The findings below come from those pages, Stellar's published docs, the verifier repositories, `@x402/stellar` 2.35.0, the x402 Stellar exact-scheme spec, and Noir 1.0.0 source. Nothing here is a deployed Kipato contract ID.

## Resolved (as of 25 Dec)

### 1. A Noir UltraHonk verifier for Soroban exists

Nethermind's [`rs-soroban-ultrahonk`](https://github.com/NethermindEth/rs-soroban-ultrahonk) is the verifier. The optimized version uses about 80M of the 400M CPU instruction limit per transaction, and proofs are padded to about 14.6 KB.

The Resources tab, read on 27 Dec 2026, names Nethermind's `rs-soroban-ultrahonk` and does not pin a release tag. Kipato still pins:

- Tag **`ultrahonk_soroban_verifier-v0.2.0-beta.1`** (22 Dec 2026)
- **Noir 1.0.0** and **Barretenberg 6.1.0**
- **Soroban SDK 30.0.0**
- **Stellar protocol 30 or newer**
- ZK flavour only: `UltraKeccakZKFlavor` (`bb` target `evm`). The non-ZK flavour (`evm-no-zk`) does not hide the witness.

The OpenZeppelin audit covers version 0.1 only. Version 0.2 is unaudited. The verifier contract's `verify_proof` does not bind a wallet, nonce, or expiry. Kipato's own contract must do that.

Noir 1.0.0 publishes Linux and macOS binaries only. This Windows machine compiles circuits in WSL Ubuntu 24.04.

### 2. x402 on Stellar

x402 on Stellar uses `@x402/core`, `@x402/express`, `@x402/fetch` and `@x402/stellar`, plus a facilitator. The payee and payer accounts both need a USDC trustline. Testnet USDC comes from the Circle faucet.

Public facilitator with no API key: `https://x402.org/facilitator`. Testnet USDC issuer `GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5`, SEP-41 contract `CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA`.

## Still open

### 3. Which signature scheme can the circuit check cheaply?

Noir 1.0.0's standard library ships black-box verifiers for:

- `std::ecdsa_secp256k1::verify_signature`
- `std::ecdsa_secp256r1::verify_signature`

It does **not** ship Ed25519, which is what Stellar accounts use.

Choice used by the income circuit: **ECDSA secp256k1** over Poseidon2 commitments of monthly totals. The issuer key is not a Stellar account key. A local ZK prove of the income circuit took about 18 seconds on this machine with the WASM Barretenberg backend.

### 4. Can x402 pay a contract address?

Unconfirmed. Use a normal **G...** account as the payee.

`@x402/stellar` 2.35.0's destination regex accepts a G-account, C-account, or M-account:

```text
/^(?:[GC][ABCD][A-Z2-7]{54}|M[ABCD][A-Z2-7]{67})$/
```

The x402 Stellar exact-scheme spec uses a G-address in its `payTo` example. A C-address `payTo` has not been settled on testnet in this repo.

### 5. What does a real M-Pesa statement look like as text?

Still needs a sample with names and numbers removed. A redacted real Safaricom PDF was not available in this workspace.

What we do have:

- Public descriptions of the Safaricom export: a password-protected PDF whose table columns are receipt, completion time, details, status, paid in, withdrawn, and balance.
- Synthetic sample text in `samples/`, labelled as invented.
- Parser tests against that synthetic layout only.

When PDF text is extracted, one table row often becomes one line of the form:

```text
Receipt  Completion time  Details  Status  Paid in  Withdrawn  Balance
RKA11AA01  2026-09-05 10:22  Funds received from 2547… - NAME  Completed  Paid in 18000.00  Balance 26200.00
```

Amounts in the PDF use two decimal places. Kipato stores them as integer cents.

## Resolved (as of 27 Dec)

### 6. Official Rules and Resources, read on 27 Dec 2026

The hackathon is Stellar Hacks: Full Orbit. Official Rules last updated 9 Dec 2026. Full notes are in [`SUBMISSION.md`](SUBMISSION.md).

Eligibility: 18+, not in a comprehensively sanctioned place, not on a restricted-party list, not an SDF employee, Stellar Hacks team member, judge, or immediate family or household member of any of them, and taking part must not break another agreement.

Prior work: only work done during the 14–29 Dec 2026 submission period is scored. The submission must be original, or use third-party material the author has the right to use. Secrets must not be exposed.

AI tools: the Official Rules do not ban AI coding assistants. The Resources tab recommends Stellar Skills and Raven MCP. Judges score what they can clone, run and confirm.

Payout: prizes are paid in XLM after Didit identity verification, a Stellar address the payee controls, and any requested tax forms, within 14 days of notice.

Resources pins: Protocol 30, Stellar CLI 30.0.1, Soroban SDK 30.0.0, JavaScript SDK 17.4.0, Node 22.12 or later. The Noir verifier is named, with no release tag. The Resources tab also says the Noir verifier proves that a statement holds but does not hide inputs yet.

## Decisions that follow

| Topic | Decision |
| --- | --- |
| Proof system | Noir 1.0.0 + Barretenberg 6.1.0, UltraHonk ZK (`evm`) |
| On-chain verifier | Nethermind `rs-soroban-ultrahonk` 0.2.0-beta.1, wrapped by Kipato's income-proof contract. Resources tab names the repo and does not pin a tag |
| Issuer signatures | ECDSA secp256k1 over Poseidon2 commitments. Local ZK prove about 18 seconds on this machine |
| x402 payee | Classic G-account until a C-address payment is proven on testnet |
| Statement samples | Synthetic, labelled, until a redacted real export is available |
| Official Rules | Read on 27 Dec 2026. See `docs/SUBMISSION.md` |
| Privacy claim | Keep monthly amounts private in the circuit, and keep the Resources-tab Noir caveat in the README |
