// Print testnet USDC balances for the agent and payee. Never print secrets.
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Keypair } from "@stellar/stellar-sdk";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = Object.fromEntries(
  readFileSync(join(root, ".env"), "utf8")
    .split(/\r?\n/)
    .map((line) => line.match(/^([A-Z0-9_]+)=(.*)$/))
    .filter(Boolean)
    .map((match) => [match[1], match[2]]),
);

const accounts = {
  agent: Keypair.fromSecret(env.AGENT_SECRET).publicKey(),
  payee: env.PAYEE_PUBLIC,
};

for (const [name, publicKey] of Object.entries(accounts)) {
  const response = await fetch(`https://horizon-testnet.stellar.org/accounts/${publicKey}`);
  if (!response.ok) {
    console.log(`${name} ${publicKey} missing`);
    continue;
  }
  const body = await response.json();
  const usdc = body.balances.find((row) => row.asset_code === "USDC" && row.asset_issuer === env.USDC_ISSUER);
  const xlm = body.balances.find((row) => row.asset_type === "native");
  console.log(`${name} ${publicKey} xlm=${xlm?.balance ?? "0"} usdc=${usdc?.balance ?? "none"}`);
}
