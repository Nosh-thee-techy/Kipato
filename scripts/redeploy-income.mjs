// Redeploy only the income-proof contract. Print IDs after the transactions succeed.
// Secrets stay in .env and are redacted from command output.

import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Keypair } from "@stellar/stellar-sdk";
import { secp256k1 } from "@noble/curves/secp256k1";
import { bytesToHex, hexToBytes } from "../packages/core/src/bytes.ts";
import { fieldToBytes32 } from "../packages/core/src/fields.ts";
import { issuerIdFromPublicKey } from "../packages/core/src/issuer.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const stellar = "C:\\Program Files (x86)\\Stellar CLI\\stellar.exe";
const envPath = join(root, ".env");

function parseEnv(text) {
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) values[match[1]] = match[2];
  }
  return values;
}

function writeEnvValue(key, value) {
  const text = readFileSync(envPath, "utf8");
  const next = text.match(new RegExp(`^${key}=`, "m"))
    ? text.replace(new RegExp(`^${key}=.*$`, "m"), `${key}=${value}`)
    : `${text.trimEnd()}\n${key}=${value}\n`;
  writeFileSync(envPath, next);
}

function redact(text) {
  return String(text ?? "").replace(/S[A-Z2-7]{55}/g, "[secret]");
}

function run(args) {
  const result = spawnSync(stellar, args, { cwd: root, encoding: "utf8" });
  const out = redact(`${result.stdout ?? ""}\n${result.stderr ?? ""}`);
  if (result.status !== 0) {
    throw new Error(`${args.filter((arg) => !/^S[A-Z2-7]{55}$/.test(arg)).join(" ")}\n${out}`);
  }
  return out.trim();
}

const networkArgs = [
  "--rpc-url",
  "https://soroban-testnet.stellar.org",
  "--network-passphrase",
  "Test SDF Network ; September 2015",
];

const env = parseEnv(readFileSync(envPath, "utf8"));
if (!env.DEPLOYER_SECRET || !env.ADMIN_SECRET || !env.ISSUER_SECRET || !env.VERIFIER_CONTRACT_ID) {
  throw new Error("Missing deploy keys or verifier ID");
}

console.log("building income-proof wasm");
const build = spawnSync(stellar, ["contract", "build", "--manifest-path", "contracts/income_proof/Cargo.toml"], {
  cwd: root,
  encoding: "utf8",
});
if (build.status !== 0) throw new Error(redact(`${build.stdout}\n${build.stderr}`));

const incomeWasm = [
  join(root, "contracts/income_proof/target/wasm32v1-none/release/income_proof.wasm"),
  join(root, "target/wasm32v1-none/release/income_proof.wasm"),
].find((path) => existsSync(path));
if (!incomeWasm) throw new Error("income_proof.wasm was not produced");

const oldId = env.CONTRACT_ID;
console.log(`superseded ${oldId}`);

const deployOut = run([
  "contract",
  "deploy",
  "--wasm",
  incomeWasm,
  "--source-account",
  env.DEPLOYER_SECRET,
  ...networkArgs,
]);
const contractId = deployOut.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).at(-1);
if (!/^C[A-Z0-9]{55}$/.test(contractId ?? "")) {
  throw new Error(`deploy did not return a contract ID:\n${deployOut}`);
}
console.log(`income_proof ${contractId}`);
console.log(deployOut);

const admin = Keypair.fromSecret(env.ADMIN_SECRET);
const initOut = run([
  "contract",
  "invoke",
  "--id",
  contractId,
  "--source-account",
  env.ADMIN_SECRET,
  ...networkArgs,
  "--send",
  "yes",
  "--",
  "init",
  "--admin",
  admin.publicKey(),
  "--verifier",
  env.VERIFIER_CONTRACT_ID,
]);
console.log("init ok");
console.log(initOut);

const issuerSecret = hexToBytes(env.ISSUER_SECRET);
const uncompressed = secp256k1.getPublicKey(issuerSecret, false);
const issuerId = await issuerIdFromPublicKey(uncompressed.subarray(1, 33), uncompressed.subarray(33, 65));
const issuerIdHex = bytesToHex(fieldToBytes32(issuerId));

const addOut = run([
  "contract",
  "invoke",
  "--id",
  contractId,
  "--source-account",
  env.ADMIN_SECRET,
  ...networkArgs,
  "--send",
  "yes",
  "--",
  "add_issuer",
  "--issuer_id",
  issuerIdHex,
]);
console.log("add_issuer ok");
console.log(addOut);
console.log(`issuer_id ${issuerIdHex}`);

writeEnvValue("CONTRACT_ID", contractId);
writeEnvValue("CONTRACT_ID_SUPERSEDED", oldId);
console.log("env updated after successful deploy");
