# Kipato: sell, understand, prove, get access

*Kipato* is Swahili for income. This is the brief: the problem, who it is for, and what we are building. The technical plan is in [`docs/BUILD_SPEC.md`](docs/BUILD_SPEC.md).

## In one line

Kipato helps a seller who earns through M-Pesa verify her orders, understand her money, and prove what she earns to a landlord or lender, without handing over her statement.

## The person: Wanjiru

Wanjiru sells shoes on TikTok and Instagram. Customers pay by M-Pesa. She has no payslip.

Her problems, in her order:

1. **Is this payment real?** Fake M-Pesa messages and reused codes cost her stock.
2. **Where does my money go?** Sales, supplier payments, loans and personal spending are one stream.
3. **How do I prove I earn enough?** A landlord asks for three months of statements. That shows every customer, supplier and personal payment.
4. **How do I get ahead?** Saving, and one day a loan or a mortgage, need someone to trust her numbers.

## The problem, in short

Most people in Kenya earn without a payslip. In 2024 informal work was about 86% of jobs in sub-Saharan Africa ([Brookings, citing ILO](https://www.brookings.edu/articles/rethinking-informality-in-africa/)). Many earn steadily, but the evidence is scattered M-Pesa payments.

The two ways to prove it today both fail her. A statement over-shares: it shows everyone she pays and everyone who pays her. A screenshot or a text under-proves: it is easy to fake, so it is not trusted.

Pressure on lenders is growing. Kenyan regulators have proposed requiring lenders to document that a borrower can repay ([TechCabal](https://techcabal.com/2026/04/21/kenya-wants-lenders-to-prove-borrowers-can-repay-before-approving-loans/)). Digital lenders often approve from mobile money activity with little income verification ([TechCabal](https://techcabal.com/2026/04/27/the-next-wave-kenya-will-make-small-loans-harder-to-justify/)). Banks such as KCB are moving toward informal earners using M-Pesa activity as evidence ([The Star](https://www.the-star.co.ke/business/2026-05-02-kcb-shifts-mortgage-model-to-tap-smes-gig-economy)).

## What Kipato does: four steps

1. **Verify.** She pastes the buyer's chat and the M-Pesa message. Kipato says RELEASE, REVIEW or HOLD, and says why. If her statement is loaded, a match is confirmed against it.
2. **Understand.** Her statement is read on her phone. Each incoming payment is labelled sale, own transfer, loan or refund. She sees money in and out by week, her restock cycle, and a suggested split between restock, personal and savings. She can ask her money questions in plain words. Only real sales count as income.
3. **Prove.** She picks a claim, such as "at least KES 45,000 a month for 3 months". A zero-knowledge proof shows the claim is true and reveals nothing else. The proof is verified by a smart contract on Stellar.
4. **Share.** She gets a link and a QR code. A landlord opens it, with no app, no wallet and no payment, and sees a tick: "Earns at least KES X a month for N months. Signed by [signer]. Checked on Stellar." The link is her **passport**.

## Who checks, and how

- **One landlord or lender:** opens the link. That is all.
- **An institution screening many people:** uses the verifier console, or an **agent** that sets the threshold from messy criteria, requests proofs, pays a small USDC fee per check over x402, and returns a shortlist with receipts. The agent saves time. The proof, not the AI, decides trust.

## Where AI and agent payments fit

- **On her side, no AI model sees her statement.** Parsing, labelling, order checks and "ask your money" run on her device with rules.
- **On the institution side, an agent** turns criteria into a threshold, screens applicants, pays per check and writes a one-line explanation. It runs in rule-based mode with no key, and in LLM mode with one.
- **Payments:** USDC over x402 on Stellar. The agent pays the service 0.01 USDC per check. Its spending cap lives in the agent's code.

## Why Stellar

- A Soroban contract verifies the zero-knowledge proof on-chain, so the check does not depend on our server being honest.
- USDC micro-payments over x402 make a per-check fee practical.
- Fees are low enough for this to work at small scale.

## What exists elsewhere, and the difference

- **Zero-knowledge income proofs** exist for gig workers elsewhere (for example Acre on Algorand, and zkTLS income tools). Kipato's difference is Stellar, M-Pesa data, and a loop that starts with the seller's daily problem rather than a one-off proof.
- **Nesti** turns rent payments into a credit record. Kipato is a neighbour, not a copy: it covers the earner's income. Nesti could be a future signer or data source.
- **OrderVerify** (the author's earlier project) checks one payment before dispatch. Kipato reuses the idea, rewritten here, so verified orders feed the income proof.

## What we build for the hackathon

**Built and live on testnet:** the income circuit, the on-chain verifier, the income-proof contract, the statement parser, the income profile, the x402-paid check and a rule-based agent.

**Building now (see the build spec):** order verification, income labelling and money-flow views, the shareable passport link, on-chain receipts, a settled x402 payment, an LLM mode for the agent, and ask-your-money.

**Shown in the pitch, not built:** saving in stablecoins on Stellar, investing, a creator campaign credential (private, no amounts), mortgage-grade claims that need debts and longer history.

**Not planned:** a credit score. There is no repayment data to support one, and a made-up number would mislead. The passport shows verified claims, which we call her *standing*.

## Honest limits

- **The signer is simulated.** The proof is only as trustworthy as who signs the data. Real signers would be Safaricom, an aggregator, or a platform. This is the key open problem and the README says so.
- **Statements and orders in the demo are invented.** A real redacted Safaricom export has not been tested.
- **The on-chain receipt is public.** It shows a wallet, a threshold, a month count and a signer. Use a fresh wallet per claim.
- **Demand is unvalidated.** Whether landlords will accept a link, and whether anyone pays per check, is untested.
- **Testnet only.**
- Whether courts or lenders accept mobile-money evidence by itself is unsettled. One news report suggested not. We have not verified it.

## Principles

- The statement stays on her device.
- Say what is simulated.
- A proof reveals the claim and nothing else.
- Do not invent numbers, scores or hashes.
- The landlord's experience must be one link.

## What a judge can check

- Contract IDs and transaction hashes in `docs/TESTNET.md`, each resolvable on a testnet explorer.
- A passport link that opens with no login and reads the receipt from the contract.
- A paid x402 check and its settlement hash, or an honest note that none exists.
- Tests that include the failing cases, and one command to run the demo.
