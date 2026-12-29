# Submission notes

Read on 27 Dec 2026 from the official DoraHacks pages for **Stellar Hacks: Full Orbit**:

- Details: https://dorahacks.io/hackathon/stellar-hacks-full-orbit/detail
- Resources: https://dorahacks.io/hackathon/stellar-hacks-full-orbit/resources
- Official Rules, last updated 9 Dec 2026: https://dorahacks.io/hackathon/stellar-hacks-full-orbit/rules

The DoraHacks countdown is the official clock. Submissions opened 14 Dec 2026 and close 29 Dec 2026 at 20:00 UTC (23:00 Nairobi). Late submissions are not accepted.

## Eligibility

You can enter alone or as a team if, both at entry and at prize payment:

- You are at least 18 and of legal age where you live.
- You are not a citizen of, located in, or ordinarily resident in Cuba, Iran, North Korea, Syria, a Russian-controlled region of Ukraine, or any other place under comprehensive U.S. sanctions.
- You are not on, or owned or controlled by anyone on, a U.S., UN, EU or UK sanctions or restricted-party list.
- You do not live where holding cryptocurrency is illegal, or requires a license you do not have.
- You are not an SDF employee, Stellar Hacks team member, judge, or an immediate family or household member of any of them.
- Taking part does not break an employer or other agreement.

The organizer may ask for eligibility information at any time.

## Prior work

Only work done during the submission period is scored. The repository as it stood at the deadline is what gets judged.

The submission must be original work, or use third-party code, assets and services you have the right to use under their licenses. It must not infringe anyone's rights, contain malware, expose secrets or private keys, or be built to break the law or harm users.

Kipato is a new repository for this hackathon. The statement-parsing idea is adapted from the author's earlier project, Mshahara, and rewritten here. Order checks follow the OrderVerify idea, rewritten here. No code is copied from Mshahara, PesaSense or OrderVerify. Those credits stay in the README.

## AI tools

The Official Rules do not ban AI coding assistants. The Resources tab recommends Stellar Skills, Raven MCP, and giving an AI assistant the Stellar Skills.

What the rules do require:

- The work scored is the work done during the hackathon.
- The submission must be original, or use third-party material you have the right to use.
- Judges score what they can clone, run and confirm. Claims they cannot confirm count as not done.
- Hidden or misleading content meant to influence judging is disqualifying.

In this product, the LLM never decides trust. If `ANTHROPIC_API_KEY` is unset, the agent stays in rule-based mode. No LLM runs on the worker side.

## Submission requirements

To be eligible, the BUIDL needs:

- A public GitHub, GitLab or Bitbucket repository with the full source and a clear README: what it does, who it is for, and how to run it. If something is unfinished or mocked, say so.
- Something that runs on Stellar testnet or mainnet, with contract IDs or transaction hashes.
- Clear run instructions: setup steps, environment variables with no secrets, and the one command that starts the demo, in a "How to run" section of the README or an `AGENTS.md` file. A live link also works.
- A demo video is optional.

Each project can win only one prize.

## Judging

Judges clone, build and run submissions, check on-chain references, and score out of 100:

- Working product — 30
- Innovation — 25
- Market fit — 25
- Code quality — 20

Ties go to the higher Working product score. Fake or borrowed on-chain evidence is disqualifying. Anything a judge cannot confirm counts as not done.

## Payout and identity checks

Prizes are valued in U.S. dollars and paid in XLM to the top ten projects. A winning project names one payee. The payee must, within 14 days of notice:

- Pass Didit identity verification: government photo ID, live selfie, sanctions and watchlist screening, and possibly device and location checks.
- Confirm every team member is eligible. The organizer may require the same check of any team member.
- Provide a Stellar address the payee controls, plus any tax forms requested, such as W-9 or W-8BEN.

If those steps are late or fail, the prize is forfeited. Winners are responsible for taxes on the prize.

## Resources that affect this repo

The Resources tab says to build against Protocol 30 and pins:

- Stellar CLI **30.0.1**
- Soroban Rust SDK **30.0.0**
- JavaScript SDK **17.4.0**
- Node **22.12 or later**

It names the Noir / UltraHonk verifier as https://github.com/NethermindEth/rs-soroban-ultrahonk and does **not** pin a release tag. Kipato still uses `ultrahonk_soroban_verifier-v0.2.0-beta.1`.

It also says: most privacy applications are testnet previews, and "The Noir verifier proves that a statement holds but does not hide inputs yet; for hidden inputs today, use a Groth16 stack."

Kipato is testnet only. Monthly amounts stay private circuit inputs. Public inputs still include wallet, threshold, month count, first month, issuer id, nonce and expiry. The README must keep that Resources-tab caveat, and must keep saying the issuer is simulated.

x402 on Stellar is listed under Agent Payments. Testnet is the right network for this demo.

## Gaps against the current repo

These are notes for submission, not silent fixes:

- `scripts/deploy.mjs` uses Stellar CLI **30.1.0** from `PATH`, `STELLAR_BIN`, a local download, or the Windows installer path. The Resources tab pins **30.0.1**.
- The API depends on `@stellar/stellar-sdk` `^17.5.0`. The Resources tab pins JavaScript SDK **17.4.0**.
- `package.json` says Node `>=20`. The Resources tab asks for Node **22.12 or later**.
- The root repo has no license file. The rules let the entrant choose a license; the public repo still needs one before submit if the team wants a stated license.
- Contract IDs in the README must resolve on a testnet explorer. Fake or borrowed hashes are disqualifying.

## How to submit

1. Confirm every team member meets the eligibility rules.
2. Register on DoraHacks and submit the BUIDL before 29 Dec 2026, 20:00 UTC.
3. Use the public repo link, README, contract IDs and transaction hashes.
4. Keep mocked and unfinished parts labelled.
5. If the project is contacted as a potential winner, complete Didit verification and payment details within 14 days.
