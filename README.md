# Kipato

Prove what you earn, without showing everything.

Kipato lets a Kenyan seller prove "I earn at least KES X a month" without handing over an M-Pesa statement. A landlord can open a passport link. A verifier's agent can check claims on Stellar and pay a small USDC fee per check over x402.

Read [`PRODUCT.md`](PRODUCT.md) first. The 26 Dec 2026 build spec is the source for this loop. Testnet IDs are in [`docs/TESTNET.md`](docs/TESTNET.md). Hackathon rules and submission notes are in [`docs/SUBMISSION.md`](docs/SUBMISSION.md).

## How to run

Need Node 20 or later, Git, and Rust with `rustup`. Deploy installs the `wasm32v1-none` target if it is missing. If Stellar CLI is not on `PATH`, deploy downloads Stellar CLI 30.1.0 into `.toolchain-dl/`. Set `STELLAR_BIN` to use a different binary. The hackathon Resources tab pins Stellar CLI 30.0.1.

On Windows, the contract build needs a working C linker. Visual Studio Build Tools with the C++ workload is enough. Deploy looks for those MSVC libraries if `LIB` is unset. If the native build is blocked, deploy retries the wasm build in WSL Ubuntu when `cargo` and `wasm32v1-none` are installed there.

```bash
npm install
npm run setup
npm run deploy
npm start
```

Then open `http://127.0.0.1:5173`.

In another terminal, with the API already running:

```bash
npm run demo
```

`npm start` is the one command that starts the demo after setup and deploy. `npm run demo` screens three synthetic applicants, prints a Wanjiru passport link, and attempts one paid x402 check. If the agent account has no testnet USDC, the demo says so and does not invent a payment hash. Settled payment hashes are in [`docs/TESTNET.md`](docs/TESTNET.md).

Setup writes secrets to `.env`. Deploy writes contract IDs to `.env` only after the transactions succeed. `.env` stays out of git. Environment variable names are listed below. No secrets belong in git.

On Windows PowerShell, if `npm` is blocked by the execution policy, use `npm.cmd` for the same commands.

A fresh clone does not include the income verification key or the UltraHonk verifier wasm. Deploy generates the key with the WASM prover and builds the pinned Nethermind verifier `ultrahonk_soroban_verifier-v0.2.0-beta.1`.

## The loop

1. **Verify orders.** The worker pastes a buyer chat and an M-Pesa SMS. Rules return RELEASE, REVIEW or HOLD. A text-only match is never shown as confirmed.
2. **Understand money.** The statement is parsed on the device. Incoming rows are labelled Sale, Own transfer, Loan, Refund or Other. Provable income counts sales only.
3. **Prove.** The worker picks a claim. A simulated issuer signs monthly sales totals. The proof shows that every month meets the threshold.
4. **Share.** The worker publishes the pass. The landlord opens `/p/<nonce>` with no login, no wallet and no payment.

## Trust model

- The proof is only as good as who signs the data. The issuer here is **simulated**. Real signers would be Safaricom, an aggregator, or a platform such as OrderVerify or Nesti.
- The prover sees monthly totals, never the statement.
- The on-chain receipt is public and pseudonymous: wallet, threshold, months, signer, time. Use a fresh wallet per claim.
- The LLM never decides trust. The proof does. No LLM runs on the worker side.
- Ask-your-money answers stay on the device.

## Contract IDs

These IDs exist on Stellar testnet:

| Contract | ID |
| --- | --- |
| Income UltraHonk verifier | `CDJ344AB6IEBUUWVW5MQR6HYSY26SY7QQ3CYFHFPPS7IHONOWKRKWFIT` |
| Income-proof contract | `CDPRHAI32ZF2D5HRKKXWYU3BRYAJPN45OSL6FWHCXZW5NM75WYLTM6ME` |
| Superseded income-proof contract | `CADPCX247LOXNLQCUHSINDASBFVGIAEUZP2KCWPLXTSRRTDCUAPUNVKS` |
| Toy verifier, smoke test only | `CDTXK3AIOZDDWTW6VOJJTZFOETNBHC6PPOTOVDHY7TVA4KHEW55OU43H` |

A fresh Chebet pass on the receipt contract is `f1598503460776708a7e9540e68eac2ad3913b123a9651be8d91e679f2bb2868`.

A Wanjiru passport from the 26 Dec demo is [http://127.0.0.1:5173/p/e14a5b8e10085e6aca556092ae278977868c1ee19a75a18ea31bf86846566609?tx=d9fd8128e501c285a42fe935e2c6f91b745a26c6a1fcf750cf4c547a1cab5929](http://127.0.0.1:5173/p/e14a5b8e10085e6aca556092ae278977868c1ee19a75a18ea31bf86846566609?tx=d9fd8128e501c285a42fe935e2c6f91b745a26c6a1fcf750cf4c547a1cab5929). The matching Stellar transaction is `d9fd8128e501c285a42fe935e2c6f91b745a26c6a1fcf750cf4c547a1cab5929`.

Settled x402 check fees from 27 Dec 2026:

- `c66a4a264849e76de1e6c0ddf1c5a9c1072092cd7cb4afaff44ce0a39180caed`
- `0e1d7c4163bcc5ad2a1359b33a6c86a33d295ad3a5dcd561f080eeed40073cea`

## Environment

Copy is not required after `npm run setup`. The important names are:

- `ISSUER_SECRET` — simulated issuer secp256k1 key, hex
- `DEPLOYER_SECRET`, `ADMIN_SECRET`, `AGENT_SECRET`, `PAYEE_SECRET`
- `PAYEE_PUBLIC` — classic G-account that receives the check fee
- `CONTRACT_ID` — income-proof contract
- `VERIFIER_CONTRACT_ID` — UltraHonk verifier for the income circuit
- `FACILITATOR_URL` — `https://x402.org/facilitator`
- `PRICE_USD` — check fee, default `0.01`
- `ANTHROPIC_API_KEY` — optional. If unset, the agent stays in rule-based mode.

Used payments and rate limits are in memory. That is enough for the demo and resets when the API restarts.

Getting testnet USDC from the Circle faucet is a manual step for the agent and payee accounts. The faucet uses a browser check, so setup cannot finish it alone.

## What is mocked or unproven

- The issuer is **simulated**.
- Statements and orders in `samples/` are invented. A real redacted Safaricom export has not been tested.
- Testnet only.
- Demand and willingness to pay are unvalidated.
- Native Barretenberg 6.1.0 crashes on this machine. Proving uses the matching WASM backend.
- x402 payment hashes are recorded only after a settled payment. The 27 Dec 2026 hashes above are those settled fees.
- The hackathon Resources tab says the Noir verifier proves that a statement holds but does not hide inputs yet. Kipato keeps monthly amounts as private circuit inputs. Public inputs still include the wallet, threshold, month count, first month, issuer id, nonce and expiry. This is a testnet demo.

## Hackathon

This repo is for Stellar Hacks: Full Orbit. The Official Rules, last updated 9 Dec 2026, and the Resources tab were read on 27 Dec 2026. Notes are in [`docs/SUBMISSION.md`](docs/SUBMISSION.md).

- Only work done during the 14–29 Dec 2026 submission period is scored.
- The submission must be original work, or use third-party material the author has the right to use. Prior ideas are credited below. No earlier project code is copied.
- The Official Rules do not ban AI coding tools. The Resources tab recommends them. In this product the LLM never decides trust.
- A demo video is optional.
- Judges clone and run the repo. Claims they cannot confirm count as not done. Fake or borrowed on-chain evidence is disqualifying.
- A prize, if awarded, is paid in XLM after Didit identity verification, a Stellar address the payee controls, and any requested tax forms, within 14 days of notice.

## Credit

The statement-parsing idea is adapted from the author's earlier project, Mshahara, and rewritten here. Order checks follow the OrderVerify idea, rewritten here. No code is copied from Mshahara, PesaSense or OrderVerify.
