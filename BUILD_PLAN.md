# Build plan

The full technical spec is [`docs/BUILD_SPEC.md`](docs/BUILD_SPEC.md). This file tracks status and the schedule.

Deadline: **29 Dec 2026, 23:00 Nairobi (UTC+3)**. Aim to submit by early afternoon on the 29th.

## Status at 26 Dec 2026

- Done: circuit, verifier, income-proof contract (pass/fail), parser, income profile, API, three dashboards, rule-based agent.
- Not done: receipts on chain, passport link, order verification, income labelling, settled x402 payment, agent LLM mode, ask-your-money, clean-machine check, Official Rules read.

## Schedule

| When | Work | Gate |
| --- | --- | --- |
| Sun 27 morning | Contract receipt + redeploy. x402 settled payment. | Fresh pass tx, `get_receipt` works, one payment hash |
| Sun 27 | Core: labelling, order checks, flow, samples, tests | `npm test` green |
| Sun 27 night to Mon 28 morning | API routes. Worker tabs 1–2. | Provable income below raw income on screen |
| Mon 28 | Worker tabs 3–4. Public passport page. | Link opens in a private window and shows the tick |
| Mon 28 midday | **Cut line.** Past this, no new features. | |
| Mon 28 afternoon | Agent LLM mode, ask-your-money, savings card, polish | Works with and without an API key |
| Tue 29 morning | README, clean-machine run, demo video, DoraHacks text | A stranger can run it |
| Tue 29 by 14:00 | Submit | |

## In parallel

- Read the Official Rules (eligibility, prior work, AI tools, payout checks).
- Three or four short conversations: a property manager, a landlord, a freelancer, a seller. Ask what they accept as proof and what they would pay.
