// Screen three synthetic applicants, publish a Wanjiru passport, and try one paid x402 check.
// Prints pass/fail and verification hashes. Payment hashes appear only if a payment settled.

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  parseStatementText,
  buildIncomeProfile,
  lastNMonths,
  labelStatement,
  ownNumberFromStatement,
} from "../packages/core/src/index.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const api = process.env.API_URL ?? "http://127.0.0.1:8787";
const thresholdKes = "45000";

async function post(path, body) {
  const response = await fetch(`${api}${path}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await response.json();
  if (!response.ok) throw new Error(json.error ?? path);
  return json;
}

async function apiUp() {
  try {
    const response = await fetch(`${api}/health`);
    return response.ok;
  } catch {
    return false;
  }
}

async function proveSample(sample, threshold, salesOnly) {
  const text = readFileSync(join(root, "samples", sample), "utf8");
  const txs = parseStatementText(text);
  const labels = salesOnly ? labelStatement(txs, { ownNumber: ownNumberFromStatement(text) }) : undefined;
  const profile = buildIncomeProfile(txs, labels ? { labels } : {});
  const source = salesOnly ? { ...profile, months: profile.provableMonths } : profile;
  const months = lastNMonths(source, 3).map((month) => ({
    month: month.month,
    amountKes: month.incomeKes.toString(),
  }));
  const wallet = await post("/v1/wallet", {});
  const bytes = await post("/v1/wallet-bytes", { publicKey: wallet.publicKey });
  const challenge = await post("/v1/challenge", {});
  const signed = await post("/v1/issue", {
    months,
    walletHex: bytes.walletHex,
    nonceHex: challenge.nonceHex,
    expiry: challenge.expiry,
    thresholdKes: threshold,
  });
  const proved = await post("/v1/prove", {
    signed,
    walletHex: bytes.walletHex,
    nonceHex: challenge.nonceHex,
    expiry: challenge.expiry,
    thresholdKes: threshold,
  });
  return { proof: proved.proof, walletHex: bytes.walletHex };
}

if (!(await apiUp())) {
  spawn("npm", ["run", "start", "--workspace=@kipato/api"], {
    cwd: root,
    stdio: "inherit",
    shell: true,
    detached: false,
  });
  for (let i = 0; i < 30; i += 1) {
    if (await apiUp()) break;
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  if (!(await apiUp())) throw new Error("API did not start");
}

const applicants = [
  { name: "Chebet", sample: "chebet-statement.txt" },
  { name: "Amina", sample: "amina-statement.txt" },
  { name: "Brian", sample: "brian-statement.txt" },
];

const results = [];
let paidProof = null;
for (const applicant of applicants) {
  let pass = false;
  let txHash = null;
  try {
    const made = await proveSample(applicant.sample, thresholdKes, false);
    const checked = await post("/v1/verify", { proof: made.proof, expectedWalletHex: made.walletHex });
    pass = Boolean(checked.pass);
    txHash = checked.txHash;
    if (pass && !paidProof) paidProof = made;
  } catch (error) {
    pass = false;
    txHash = error instanceof Error ? error.message : "prove or verify failed";
  }
  results.push({ name: applicant.name, pass, txHash });
  console.log(`${applicant.name}: ${pass ? "pass" : "fail"} ${txHash ?? ""}`);
}

try {
  const wanjiru = await proveSample("wanjiru-statement.txt", "30000", true);
  const published = await post("/v1/publish", {
    proof: wanjiru.proof,
    expectedWalletHex: wanjiru.walletHex,
    holderName: "Wanjiru Njeri",
  });
  console.log(`Wanjiru passport: ${published.link}`);
  console.log(`Wanjiru tx: ${published.txHash}`);
} catch (error) {
  console.log(`Wanjiru passport failed: ${error instanceof Error ? error.message : "unknown"}`);
}

const health = await fetch(`${api}/health`).then((response) => response.json());
if (health.payment === "live" && paidProof) {
  try {
    const paid = await fetch(`${api}/v1/check`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ proof: paidProof.proof, expectedWalletHex: paidProof.walletHex }),
    });
    if (paid.status === 402) {
      console.log("Paid x402 check: no settled payment. The agent account needs testnet USDC.");
    } else {
      const body = await paid.json();
      const header = paid.headers.get("PAYMENT-RESPONSE") ?? paid.headers.get("payment-response");
      console.log(`Paid x402 check status=${paid.status} tx=${body.txHash ?? "none"} payment=${header ?? "none"}`);
    }
  } catch (error) {
    console.log(`Paid x402 check failed: ${error instanceof Error ? error.message : "unknown"}`);
  }
} else {
  console.log("Paid x402 check skipped: payment is not live.");
}

const passes = results.filter((row) => row.pass).length;
const fails = results.filter((row) => !row.pass).length;
console.log(`done passes=${passes} fails=${fails}`);
