// Build a Prover.toml for the income circuit from synthetic monthly totals.
// The issuer is simulated. Amounts are whole shillings.

import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { publicInputs, signMonthlyTotals } from "../packages/core/src/issuer.ts";
import { bytes32ToFieldPair } from "../packages/core/src/fields.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const wallet = Uint8Array.from({ length: 32 }, () => 0x11);
const nonce = Uint8Array.from({ length: 32 }, () => 0x22);
const expiry = 1893456000n;
const thresholdKes = 45000n;
const months = [
  { month: "2026-09", amountKes: 48000n },
  { month: "2026-10", amountKes: 47000n },
  { month: "2026-11", amountKes: 50000n },
];

const signed = await signMonthlyTotals(months, wallet, nonce, expiry, thresholdKes);
const pubs = publicInputs({
  wallet,
  thresholdKes,
  nMonths: 3,
  firstMonth: "2026-09",
  issuerId: signed.issuerId,
  nonce,
  expiry,
});

const amounts = ["48000", "47000", "50000", "0", "0", "0"];
const salts = [...signed.salts, "0", "0", "0"];
const monthIds = ["202609", "202610", "202611", "0", "0", "0"];
const toBytes = (hex) => `[${[...hex].reduce((acc, _, i) => (i % 2 ? acc : [...acc, `0x${hex.slice(i, i + 2)}`]), []).join(", ")}]`;

const toml = `amounts = [${amounts.map((v) => `"${v}"`).join(", ")}]
salts = [${salts.map((v) => `"${v}"`).join(", ")}]
months = [${monthIds.map((v) => `"${v}"`).join(", ")}]
pubkey_x = ${toBytes(signed.pubkeyXHex)}
pubkey_y = ${toBytes(signed.pubkeyYHex)}
signature = ${toBytes(signed.signatureHex)}
wallet_0 = "${pubs[0]}"
wallet_1 = "${pubs[1]}"
threshold = "${pubs[2]}"
n_months = "${pubs[3]}"
first_month = "${pubs[4]}"
issuer_id = "${pubs[5]}"
nonce_0 = "${pubs[6]}"
nonce_1 = "${pubs[7]}"
expiry = "${pubs[8]}"
`;

writeFileSync(join(root, "circuits/income/Prover.toml"), toml);
writeFileSync(
  join(root, "circuits/income/target/signed.json"),
  JSON.stringify(
    { signed, pubs, wallet: "11".repeat(32), nonce: "22".repeat(32) },
    (_, value) => (typeof value === "bigint" ? value.toString() : value),
    2,
  ),
);
console.log("wrote circuits/income/Prover.toml");
console.log(`issuer_id=${signed.issuerId}`);
void bytes32ToFieldPair;
