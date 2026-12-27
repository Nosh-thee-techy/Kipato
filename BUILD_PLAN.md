# Kipato build plan

Deadline: 29 Dec 2026, 23:00 Nairobi. Submit by the afternoon.

The work is split into six sections. The gate is Section 1 and 2 working together by the end of 26 Dec.

## Unknowns to resolve first (before writing code)

### Resolved (as of 25 Dec)

1. A Noir UltraHonk verifier for Soroban exists (Nethermind's `rs-soroban-ultrahonk`). The optimized version uses about 80M of the 400M CPU instruction limit per transaction, and proofs are padded to about 14.6 KB. The Resources tab, read on 27 Dec 2026, names that repo and does not pin a release tag.
2. x402 on Stellar uses the packages `@x402/core`, `@x402/express`, `@x402/fetch` and `@x402/stellar`, plus a facilitator. The payee and payer accounts both need a USDC trustline, and testnet USDC comes from the Circle faucet.

### Resolved (as of 27 Dec)

6. The Official Rules and Resources tabs were read. Eligibility, prior-work scoring, AI-tool guidance, and payout or identity checks are in [`docs/SUBMISSION.md`](docs/SUBMISSION.md).

### Still open

3. Which signature scheme can the circuit check cheaply?
4. Can x402 pay a contract address? Unconfirmed, so use a normal G... account as the payee.
5. What does a real M-Pesa statement look like as text? Needs a sample with names and numbers removed.

Findings so far are in [`docs/UNKNOWNS.md`](docs/UNKNOWNS.md).

## Section 1: Chain (Stellar, Soroban)

Purpose: the trusted place where proofs are checked and receipts are made.

Deliverables

- A contract with an admin-managed list of trusted issuer keys.
- A verify function that takes a proof plus public inputs: wallet, threshold, months, issuer, challenge nonce, expiry.
- Rejection of reused nonces and expired proofs.
- A recorded event or transaction that serves as the receipt.
- Unit tests for each rejection case.
- Deployed to testnet, with contract IDs written down only after deploy.

Done when: a valid proof passes on testnet, and a reused, expired, wrong-wallet or untrusted-issuer proof fails.

Depends on: Section 2.

## Section 2: Proof (Noir circuit). This is the gate.

Purpose: prove "every one of N months is at least the threshold" without revealing amounts.

Deliverables

- A circuit that checks the issuer's signature over the monthly totals.
- A check that every month meets the threshold, and that the months are consecutive.
- Public inputs bound to the wallet and challenge nonce, so a proof cannot be reused or lent.
- Test vectors: passing, below threshold, tampered data, wrong issuer.
- Whole-number amounts only.

Done when: a toy proof verifies on testnet today, and the real circuit by the end of 26 Dec.

Fallback if the gate fails: verify proofs in a verifier service and have the contract store only that service's signed result. The README says so plainly.

## Section 3: Backend

Purpose: the issuer, the prover and the paid endpoint.

Deliverables

- Issuer service (simulated): signs monthly totals. Labelled as simulated everywhere.
- Prover service: builds a proof from signed totals, a threshold and a challenge.
- Paid proof endpoint: protected with x402 so a verifier's agent pays in USDC before receiving a proof.
- Config through environment variables, with no secrets in git.
- Tests for each service.

Done when: a script can request a proof, pay for it, and get a valid proof back.

Depends on: Section 2 for proofs, the x402 unknown above for payment.

## Section 4: Frontend

Purpose: two simple pages that make the product understandable in 30 seconds.

Worker page

- Open a statement privately, including password-protected PDFs, read in the browser.
- Show an income profile: monthly income, steadiness, a suggested split.
- Create a testnet wallet in the browser, funded by friendbot.
- Request a signed summary from the issuer.

Verifier page

- Enter a wallet and a threshold.
- Show pass, fail or expired, with a link to the transaction.

Statement parser (rewritten fresh): read the date, money in and money out for each row, then group by month. Tests with sample statements.

Done when: a sample statement produces a profile, and the verifier page shows a pass.

## Section 5: Agent (AI and payments)

Purpose: show the verifier's side of the product.

Deliverables

- A tool-calling agent: read criteria, request proofs, pay, verify on-chain, summarise.
- A rule-based mode that needs no AI key.
- A spending cap in the agent's code.
- A demo script that screens three applicants and prints transaction hashes.

Done when: one command runs the demo and ends with two passes, one fail and three payment hashes.

Depends on: Sections 1 to 3.

## Section 6: Docs, tests and delivery

Deliverables

- README: what it does, who it is for, one-command run, environment variables, contract IDs, and what is mocked.
- A spec with invariants, in the style of the earlier project's spec.
- Comments on every check and every step.
- A test of a fresh clone on a clean machine.
- An optional demo video.
- Submission on DoraHacks before the afternoon of 29 Dec.

## Section 7: Environment, fixtures and packaging

Purpose: make the project runnable by a judge on a clean machine.

Deliverables

- A setup script that creates demo keys (admin, issuer, worker, three applicants, verifier agent), funds them through friendbot, and adds USDC trustlines. Getting testnet USDC from the Circle faucet is a documented manual step.
- Pinned versions of the Noir, Barretenberg, Stellar CLI and Rust toolchains.
- A Docker image or prebuilt circuit artifacts, so judges do not have to install the Noir toolchain.
- Synthetic statements for three applicants: one clear pass, one pass, and one fail (a month below the threshold or a gap month).
- Measured proving time and verification cost, written in the README.
- Basic safeguards on the paid endpoint: single-use challenge nonces, one proof per payment, simple rate limits.
- A public repo from day one with frequent small commits, so the history shows the work was done during the hackathon.
- The DoraHacks submission text: description, screenshots, repo link, contract IDs and transaction hashes.

In parallel, not code: three to five short conversations with a property manager, a landlord and freelancers about how they handle proof of income today.

## Minimum submission

If the plan slips by the evening of 28 Dec, submit this and stop: a verified proof on testnet, the verifier page, a statement-to-profile demo with sample data, the README with contract IDs, and the honest limits.

## Schedule

| Day | Work |
| --- | --- |
| 25 Dec | Repo, spec, toy Noir proof verified on testnet |
| 26 Dec | Real circuit and contract. Gate. |
| 27 Dec | Statement parser, then paid proof endpoint |
| 28 Dec | Pages, agent demo, README, fresh-clone test |
| 29 Dec | Buffer. Submit in the afternoon. |

## Cut line

If behind, drop in this order: suggested split, agent AI mode (keep the rule-based one), demo video. Never drop the tests, the README or the honest limits.

## Rules for any coding agent working on this repo

- Read PRODUCT.md first.
- Comment each check and each step with what it does and why.
- Amounts are whole numbers in the smallest unit. No floats.
- Anything simulated is labelled as simulated.
- Never invent an address, contract ID, key or transaction hash.
- No secrets in git.
- Do not copy code from earlier projects. Rewrite and credit the idea in the README.
