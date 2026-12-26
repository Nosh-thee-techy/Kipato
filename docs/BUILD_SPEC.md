# Kipato build spec (the prompt for any coding agent)

Status: written 26 Dec 2026, from a full read of this repo at commit `a6c5c91`.
Read `PRODUCT.md` first for the story. This file says what to build, where, and in what order.

## 0. Rules for any agent working here

1. Comment every check. Say *why* it exists, not what the line does.
2. Money is whole integers. Shillings in circuits and contracts, cents when parsing. No floats.
3. Label anything simulated as simulated, in the UI, the API response and the README.
4. Never invent a contract ID, address, key or transaction hash. Only write one after a transaction succeeded.
5. No secrets in git. `.env` stays ignored.
6. Do not copy code from Mshahara, PesaSense or OrderVerify. Rewrite fresh and credit the idea in the README.
7. Every new rule gets a test, including the failing case.
8. Work on a branch. Do not push `main`.

## 1. Where we are

Built and verified on Stellar testnet (see `docs/TESTNET.md`):

| Layer | State |
| --- | --- |
| Circuit `circuits/income` | Done. Every month of N is at least T, issuer ECDSA signature, wallet, nonce and expiry bound as public inputs. |
| Verifier | Done. Nethermind UltraHonk verifier on testnet. |
| Contract `contracts/income_proof` | Done for pass/fail. Checks wallet, trusted issuer, expiry, nonce, public inputs, then calls the verifier. Emits an event. **Stores no receipt.** |
| Core `packages/core` | Statement parser, monthly income profile, steadiness, needs/wants/savings split, simulated issuer, Poseidon2 commitments. |
| API `services/api` | Wallet, challenge, issue, prove, verify, paid check over x402, rule-based agent. |
| Web `apps/web` | Landing, simulated login, worker, verifier, agent dashboards. |

Gaps this spec closes:

1. No order verification (the OrderVerify idea).
2. Income counts every incoming payment, so loans, own transfers and refunds inflate a proof.
3. No shareable passport link. A verifier must paste proof JSON.
4. The contract keeps no receipt, so a link cannot read an on-chain result.
5. No settled x402 payment hash yet.
6. The agent has no AI mode.
7. No savings, ask-your-money or standing views.
8. Setup is untested on a clean machine.

## 2. Architecture

```
 WORKER DEVICE (browser)                         KIPATO API (Node/Express)                 STELLAR TESTNET
 ───────────────────────                         ─────────────────────────                 ───────────────
 statement text  ─┐
 order chat+SMS  ─┤  parse, classify, match
                  │  (packages/core, runs here)
                  │  raw text NEVER leaves
                  ▼
 monthly SALES totals ──── totals only ────────►  /v1/challenge  nonce + expiry
 (whole KES per month)                            /v1/issue      SIMULATED issuer signs
                                                  /v1/prove      Noir UltraHonk proof (WASM bb)
                       ◄──── proof ──────────────
                                                  /v1/check  (x402 paid)  ───────────────►  income_proof.verify()
 passport link  /p/<nonce>?tx=<hash>                    │                                     ├─ UltraHonk verifier contract
        │                                               └─ tx hash ◄──────────────────────── └─ stores Receipt(nonce)
        ▼
 LANDLORD (no wallet, no payment)  ──── GET /v1/receipt/:nonce ───► simulate get_receipt() (free read)
 sees: ✓ tick + signer + Stellar link

 VERIFIER AGENT (bulk) ── x402 USDC ──► /v1/check, spend cap in agent code, rule-based or LLM criteria
```

Trust model, to be stated in the UI and README:

- The proof is only as good as who signs the data. The issuer here is **simulated**. Real signers would be Safaricom, an aggregator, or a platform such as OrderVerify or Nesti.
- The prover sees monthly totals, never the statement.
- The on-chain receipt is public and pseudonymous: wallet, threshold, months, signer, time. The worker should use a fresh wallet per claim. The UI says so.
- The LLM never decides trust. The proof does. No LLM runs on the worker side.

## 3. Product loop and screens

Lead persona: **Wanjiru**, sells shoes on TikTok and Instagram, paid by M-Pesa.

Loop: **Verify orders → Understand money → Prove → Share.**

### Routes

| Route | Who | Purpose |
| --- | --- | --- |
| `/` | anyone | Landing. Tell the Wanjiru story in four steps. |
| `/login` | demo | Simulated login. Add the persona **Wanjiru Njeri** with a new synthetic statement. |
| `/app/worker` | seller | Four tabs below. |
| `/p/:nonce` | **anyone, no login** | Passport. The landlord's whole experience. |
| `/app/verifier` | institution | Console: set a rule, paste or scan a proof, verify. Keep what exists. |
| `/app/agent` | institution | Bulk screening, pays over x402. Keep what exists, add LLM mode. |

### Worker tab 1: Orders (verify)

- Two paste boxes: the buyer chat, and the M-Pesa confirmation SMS.
- Output: **RELEASE / REVIEW / HOLD** with plain reasons.
- If a statement is loaded (tab 2), upgrade a match to **Confirmed on your statement**. A text-only match is never shown as confirmed.
- Verified orders are stored on the device (localStorage, wrapped in try/catch) and feed tab 2.
- Rules (deterministic, no LLM): receipt code format, code found on statement, amount equal to order total, payer name similarity, code reused across orders, code date inconsistent with order date, edited-looking amounts.

### Worker tab 2: Money (understand)

- Load the statement (file drop or sample). Parsed on device.
- Every incoming row gets a source label: **Sale, Own transfer, Loan, Refund, Other**. Rules first (Fuliza and M-Shwari keywords for loans, the user's own number for own transfers, reversal text for refunds). A row matching a verified order is a Sale. One tap changes any label.
- Views: weekly money in vs out, restock cycle (days between supplier payments), steadiness, **provable income per month = Sales only**.
- Suggested split: restock / personal / savings, using the existing split logic.
- Savings card (show, don't transact): what moving the savings share into USDC on Stellar looks like, with the testnet caveat.
- **Ask your money**: a text box answered by rules over the parsed rows, fully on device. Intents: spend by category, best week, biggest supplier, income this month, "can I afford rent of X". No server call.

### Worker tab 3: Prove

- Choose a claim template: **Rent** (X times rent for N months), **Supplier credit** (flat threshold), **Custom**.
- Shows what the claim will reveal and what it hides. Warns if a month fails, with the gap in KES.
- Wallet: reuse the current flow. Offer "new wallet for this claim".
- Runs challenge → issue → prove. About 18 s, show progress.
- On success it submits the proof for on-chain verification and stores the receipt (tab 4). Today the verifier does this; the worker should be able to publish their own pass so the landlord needs nothing.

### Worker tab 4: Passport (share)

- A card: name, claim ("Earns at least KES X a month for N months"), signer with a **Simulated issuer** badge, date, Stellar check link.
- Actions: copy link, QR code, WhatsApp share, revoke note ("proof expires"; receipts are permanent).
- **Standing** summary: the list of active claims. Not a credit score. No number is invented.
- Roadmap strip, not built: creator campaign credential, mortgage-grade claim.

### `/p/:nonce` public passport (landlord view)

- Loads `GET /v1/receipt/:nonce`. No wallet, no payment, no login.
- States: **Verified** (tick, claim, signer, date, link to the transaction), **Not found**, **Expired signer** (issuer removed), **Network error**.
- One line explains what the verifier learned and what they did not.
- Optional "Verify for yourself": shows the contract ID and a `stellar contract invoke` command that reproduces the read.

### Agent page (bulk)

- Criteria box. Rule-based parse stays the default. If `ANTHROPIC_API_KEY` is set, use an LLM to turn messy text ("three times rent, 45k, last quarter, no gaps") into `{thresholdKes, nMonths}`, show the parsed result for confirmation, and write a one-line explanation per applicant.
- The agent pays 0.01 USDC per check over x402, spend cap in code, one proof per payment.
- Output: shortlist, payment hash, receipt hash, total spent.

## 4. Backend

All amounts are whole numbers. Add these, keep existing routes.

| Route | Auth | Purpose |
| --- | --- | --- |
| `GET /v1/receipt/:nonce` | public | Simulates `get_receipt(nonce)` on the contract. Free. Returns the receipt or 404. Cache for 30 s. |
| `POST /v1/publish` | worker proof | Submits a proof to `verify` on the worker's behalf and returns `{nonceHex, txHash, link}`. Server fee paid by the service. Rate limited. |
| `POST /v1/agent/screen` | unchanged | Add `mode: "rule-based" or "llm"` and the parsed criteria in the response. |

Changes to existing code:

- `services/api/src/agent.ts`: add `parseCriteriaLlm()` behind `ANTHROPIC_API_KEY`. On any failure fall back to `parseCriteria()`. Validate the result: threshold and months are positive whole numbers within sane bounds. Never let the model change the spending cap.
- `services/api/src/chain.ts`: add `readReceipt(nonceHex)` using `simulateTransaction`, no signing.
- `usedPayments` and rate limits are in memory. Fine for the demo, note it in the README.
- x402 payee stays a classic `G...` account.

## 5. Chain

`contracts/income_proof/src/lib.rs`:

```rust
#[contracttype] pub struct Receipt {
    pub wallet: BytesN<32>, pub threshold_kes: u64, pub n_months: u32,
    pub first_month: u32, pub issuer_id: BytesN<32>, pub verified_at: u64,
}
```

- Add `DataKey::Receipt(BytesN<32>)`. In `verify`, after the nonce is marked used, store the receipt under the nonce and **extend its TTL** (persistent storage expires otherwise). Extend the nonce entry the same way.
- Add `pub fn get_receipt(env, nonce) -> Option<Receipt>`.
- Tests: receipt stored on success, absent after each rejection, TTL extended, `get_receipt` of an unknown nonce is `None`.
- Redeploy. This yields a **new** `CONTRACT_ID`. Update `.env`, `README.md` and `docs/TESTNET.md` only after the transactions succeed. Keep the old contract listed as superseded.

The circuit does not change. If a claim type beyond "every month at least T" is wanted later, it needs a new circuit and verifier. Not this week.

## 6. Core (`packages/core`), all runs in the browser

New files, each with tests:

- `classify.ts`: `classifyIncome(tx, ctx) → "sale" | "own" | "loan" | "refund" | "other"`. `ctx` carries the user's number and verified order receipts.
- `orders.ts`: `checkOrder({chat, sms, statementTxs?}) → {verdict, reasons[], confirmedOnStatement}`.
- `flow.ts`: weekly in/out, restock cycle, provable monthly income (sales only).
- `ask.ts`: intent matcher over parsed rows.
- Extend `buildIncomeProfile` to accept a label override map and compute `provableMonths` from sales only.
- New sample `samples/wanjiru-statement.txt` and `samples/wanjiru-orders.txt`: invented, labelled synthetic, with at least one loan, one own transfer, one refund, one reused code and one edited amount.

## 7. Build order

Dependencies first. Stop and report at each gate.

| # | Task | Gate |
| --- | --- | --- |
| 1 | Contract: receipt + TTL + tests, redeploy, update `TESTNET.md` | `cargo test` passes; a fresh pass tx hash exists and `get_receipt` returns it |
| 2 | x402: get USDC to the agent account, run one paid check | A settled payment hash is recorded, or the README says plainly there is none |
| 3 | Core: classify, orders, flow, tests, Wanjiru samples | `npm test` green, including failing cases |
| 4 | API: `/v1/receipt`, `/v1/publish` | API tests green |
| 5 | Web: worker tabs 1–2 | Wanjiru's provable income is lower than her raw income on screen |
| 6 | Web: tabs 3–4 and `/p/:nonce` | Open the link in a private window, no login, see the tick |
| 7 | Agent LLM mode, Ask your money, savings card | Works with and without an API key |
| 8 | README rewrite, clean-machine run of `npm run setup && deploy && start`, demo video | A stranger can run it |

**Cut line:** if gate 6 is not met by midday 28 Dec, stop adding features and polish what works.

## 8. Tests and checks

- `npm test` runs core, API and contract tests.
- `npm run demo` extends to: three applicants, the Wanjiru passport link printed, one paid x402 check.
- Before submit: fresh clone, fresh `.env`, run the README commands exactly. Fix whatever breaks.
- Open every link in the README. Confirm every contract ID and hash resolves on a testnet explorer.

## 9. Mocked or unproven, say so in the README

- Issuer is simulated.
- Statements and orders are synthetic. A real redacted Safaricom export has not been tested.
- Testnet only.
- Demand and willingness to pay are unvalidated.
- Official Rules not yet read.
