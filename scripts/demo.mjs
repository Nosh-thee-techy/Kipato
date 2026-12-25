// Screen three synthetic applicants. Rule-based mode needs no AI key.
// Prints pass/fail and verification hashes. Payment hashes appear only if x402 is live.

import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseStatementText, buildIncomeProfile, lastNMonths } from "../packages/core/src/index.ts";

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
for (const applicant of applicants) {
  const text = readFileSync(join(root, "samples", applicant.sample), "utf8");
  const profile = buildIncomeProfile(parseStatementText(text));
  const months = lastNMonths(profile, 3).map((month) => ({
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
    thresholdKes,
  });
  let pass = false;
  let txHash = null;
  try {
    const proved = await post("/v1/prove", {
      signed,
      walletHex: bytes.walletHex,
      nonceHex: challenge.nonceHex,
      expiry: challenge.expiry,
      thresholdKes,
    });
    const checked = await post("/v1/verify", { proof: proved.proof, expectedWalletHex: bytes.walletHex });
    pass = Boolean(checked.pass);
    txHash = checked.txHash;
  } catch (error) {
    pass = false;
    txHash = error instanceof Error ? error.message : "prove or verify failed";
  }
  results.push({ name: applicant.name, pass, txHash });
  console.log(`${applicant.name}: ${pass ? "pass" : "fail"} ${txHash ?? ""}`);
}

const passes = results.filter((row) => row.pass).length;
const fails = results.filter((row) => !row.pass).length;
console.log(`done passes=${passes} fails=${fails}`);
