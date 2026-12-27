# Kipato

Working name. "Kipato" is Swahili for income.

## In one line

Kipato lets a freelancer, creative or gig worker prove "I earn at least KES X a month" to a landlord, SACCO or lender, without handing over their M-Pesa statements. The verifier's AI agent checks the claim on Stellar and pays a small fee for each check.

## The problem

Most people in Kenya earn without a payslip. In 2024, informal work made up about 86% of all jobs in sub-Saharan Africa ([Brookings, citing ILO](https://www.brookings.edu/articles/rethinking-informality-in-africa/)). Many freelancers, creatives and gig workers earn steadily, but the money arrives as scattered M-Pesa payments.

When they need to be believed, to rent a home, get a loan, apply for a mortgage or win funding, they face a bad choice:

- Share the full statement. It shows every contact, purchase and debt. A PDF is also easy to edit, so careful verifiers don't fully trust it.
- Share nothing. They get turned down, or asked for more.

The other side has the mirror problem. A property manager or SACCO officer with a pile of applications has no cheap, trustworthy way to check what they are told.

The pressure on lenders is growing. Kenyan regulators have proposed requiring lenders to document that a borrower can repay ([TechCabal](https://techcabal.com/2026/04/21/kenya-wants-lenders-to-prove-borrowers-can-repay-before-approving-loans/)). Digital lenders often approve loans from mobile money activity with little verification of income ([TechCabal](https://techcabal.com/2026/04/27/the-next-wave-kenya-will-make-small-loans-harder-to-justify/)). Banks such as KCB are moving to serve informal earners using M-Pesa activity as evidence ([The Star](https://www.the-star.co.ke/business/2026-05-02-kcb-shifts-mortgage-model-to-tap-smes-gig-economy)).

What we have not verified: how Kenyan landlords actually screen tenants, and whether anyone would pay per check. Both are assumptions we are testing with real people.

## Who it is for

The worker (our user). A freelancer, creative or gig worker in Nairobi with a smartphone, paid mostly through M-Pesa. They need to be believed, first for renting a home, later for loans and funding.

The verifier (our customer). A property manager, landlord, SACCO, lender or funder who has to decide quickly and wants proof, not promises.

Not for yet: feature-phone and USSD users, salaried employees, and people who need a full credit assessment.

## What already exists, and how this differs

- Payslips. Most of our users don't have them.
- Full statements. They over-share and can be edited.
- Lenders' own scoring from M-Pesa data. It is automatic and opaque to the applicant, with little income verification.
- Rent-payment records. Platforms like Nesti build credit records from rent paid through their platform ([WeAreTech Africa](https://www.wearetech.africa/en/fils-uk/tech-stars/kenya-david-kimani-s-nesti-turns-rent-payments-into-credit-scores-to-expand-access-to-loans)).

Kipato proves income coming in, from any statement, reveals only whether a threshold is met, can be checked by any verifier on Stellar, and does not require the worker to use a particular platform. Platforms like Nesti, and tools like OrderVerify that verify individual sales, could later become the trusted signers of the data. They are complements, not rivals.

## The solution

### For the worker

1. Open their M-Pesa statement privately on their own phone. Nothing is uploaded.
2. See an income profile: monthly income and how steady it is.
3. Receive a signed summary of the monthly totals from an issuer. In this demo the issuer is simulated.
4. When asked, prove "at least KES X a month for the last N months" without showing amounts, clients or transactions.

### For the verifier

1. State what is needed, for example "three times the rent, for three months".
2. Their agent asks each applicant for a proof and pays a small fee per check.
3. The proof is verified on Stellar, and the transaction is kept as a receipt for the file.
4. The agent returns a shortlist with a plain-language explanation.

What the verifier learns: pass or fail for their threshold, and who signed the underlying data. Nothing else.

## How AI and agent payments fit

- The agent belongs to the verifier. It is useful when one person screens many applicants.
- Its work: turn messy criteria ("3x rent, no gaps") into a threshold, request proofs, pay for each, verify on-chain, and summarise.
- The payment: a micro-fee of a few cents in USDC for each check, sent over x402 on Stellar, plus the normal network fee. The amount is configurable.
- Spending cap: enforced in the agent's code, not on-chain.
- AI never decides trust. The cryptographic proof does. The agent also has a rule-based mode, so the demo runs without any AI key.
- No AI on the worker side in this version, so statements stay on the device.

## Why Stellar

- Cheap, fast settlement makes cents-level payments per check practical.
- USDC and x402 give agents a way to pay without accounts or billing.
- A Soroban contract verifies the proof, so any verifier can check the result without trusting us.
- Other contracts can later build on the verified result.

## What we are building for the hackathon

Must: statement to income profile, income proof verified on a Soroban contract, a verifier page.

Should: the verifier's agent pays per check over x402 and screens several applicants.

Could: a suggested needs, wants and savings split shown on the profile.

Roadmap, not built:

- A pay link that splits incoming money automatically, as a smart contract.
- Saving in stablecoins and investing through Stellar's lending and yield products.
- Rent-payment and verified-sales claims from platforms like Nesti and OrderVerify.
- Chama and group savings.
- Stronger claims for mortgages and funders.
- USSD access.

## Honest limits

- The issuer is simulated. It signs whatever it is given. Real use needs a signer who sees the source data, such as Safaricom, an aggregator or a platform.
- Proving runs on our backend, which sees the monthly totals but never the raw statement.
- A threshold proof reveals that the worker clears the threshold.
- This is not a credit score and does not replace a lender's own affordability check.
- Demand and willingness to pay are unproven.
- Statement parsing depends on the layout and is tested only on the samples we have.
- Smartphone only, testnet only.
- The hackathon Resources tab says the Noir verifier proves that a statement holds but does not hide inputs yet. Monthly amounts stay private circuit inputs. Public inputs still include the wallet, threshold, months, issuer, nonce and expiry.

## Principles

- The statement never leaves the device.
- Money is stored as whole numbers, never decimals.
- Anything simulated is labelled as simulated, in the app and in the README.
- Nothing is invented: no addresses, contract IDs or transaction hashes until they exist.
- Only work done during the hackathon is scored, so this is a new repository. The statement-parsing approach is adapted from the author's earlier project, Mshahara, and rewritten here.

## What a judge can check

- One command starts the demo.
- A sample statement produces a profile and a proof.
- The verifier page shows a pass.
- The agent demo screens three applicants and shows transaction hashes on Stellar testnet.
- Contract IDs are listed in the README.
