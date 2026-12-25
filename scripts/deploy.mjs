// Deploy the income UltraHonk verifier and the income-proof contract.
// Contract IDs are printed only after the transactions succeed.
// Secrets stay in .env.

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

function run(args, extraEnv = {}) {
  const result = spawnSync(stellar, args, {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, ...extraEnv },
  });
  if (result.status !== 0) {
    throw new Error(redact(`${args.filter((arg) => !/^S[A-Z2-7]{55}$/.test(arg)).join(" ")}\n${result.stdout}\n${result.stderr}`));
  }
  return (result.stdout || "").trim();
}

const networkArgs = [
  "--rpc-url",
  "https://soroban-testnet.stellar.org",
  "--network-passphrase",
  "Test SDF Network ; September 2015",
];

if (!existsSync(envPath)) throw new Error("Run npm run setup first.");
if (!existsSync(stellar)) throw new Error("Stellar CLI 30.1.0 is not installed at the expected path.");

const env = parseEnv(readFileSync(envPath, "utf8"));
if (!env.DEPLOYER_SECRET) throw new Error("DEPLOYER_SECRET is missing from .env");
if (!env.ISSUER_SECRET) throw new Error("ISSUER_SECRET is missing from .env");

const vkPath = join(root, "circuits/income/target/vk");
if (!existsSync(vkPath)) throw new Error("Income verification key is missing. Run npm run prove:income.");

const deployer = Keypair.fromSecret(env.DEPLOYER_SECRET);
console.log(`deployer ${deployer.publicKey()}`);

// Build the income-proof contract wasm. The UltraHonk verifier wasm is already built.
const build = spawnSync(
  stellar,
  ["contract", "build", "--manifest-path", "contracts/income_proof/Cargo.toml"],
  { cwd: root, encoding: "utf8" },
);
if (build.status !== 0) {
  throw new Error(`contract build failed\n${build.stdout}\n${build.stderr}`);
}

const incomeWasm = [
  join(root, "contracts/income_proof/target/wasm32v1-none/release/income_proof.wasm"),
  join(root, "target/wasm32v1-none/release/income_proof.wasm"),
].find((path) => existsSync(path));
if (!incomeWasm) throw new Error("income_proof.wasm was not produced");

const verifierWasm = join(
  root,
  ".toolchain-dl/rs-soroban-ultrahonk/target/wasm32v1-none/release/rs_soroban_ultrahonk.wasm",
);
if (!existsSync(verifierWasm)) throw new Error("UltraHonk verifier wasm is missing");

let verifierId = env.VERIFIER_CONTRACT_ID;
if (!verifierId) {
  // Flavour 1 is the ZK UltraHonk verifier. The VK is fixed at deploy.
  verifierId = run([
    "contract",
    "deploy",
    "--wasm",
    verifierWasm,
    "--source-account",
    env.DEPLOYER_SECRET,
    ...networkArgs,
    "--",
    "--vk_bytes-file-path",
    vkPath,
    "--flavour",
    "1",
  ]);
  writeEnvValue("VERIFIER_CONTRACT_ID", verifierId);
  console.log(`verifier ${verifierId}`);
}

let contractId = env.CONTRACT_ID;
if (!contractId) {
  contractId = run([
    "contract",
    "deploy",
    "--wasm",
    incomeWasm,
    "--source-account",
    env.DEPLOYER_SECRET,
    ...networkArgs,
  ]);
  writeEnvValue("CONTRACT_ID", contractId);
  console.log(`income_proof ${contractId}`);
}

const adminSecret = env.ADMIN_SECRET || env.DEPLOYER_SECRET;
const admin = Keypair.fromSecret(adminSecret);

run([
  "contract",
  "invoke",
  "--id",
  contractId,
  "--source-account",
  adminSecret,
  ...networkArgs,
  "--send",
  "yes",
  "--",
  "init",
  "--admin",
  admin.publicKey(),
  "--verifier",
  verifierId,
]);

const issuerSecret = hexToBytes(env.ISSUER_SECRET);
const uncompressed = secp256k1.getPublicKey(issuerSecret, false);
const issuerId = await issuerIdFromPublicKey(uncompressed.subarray(1, 33), uncompressed.subarray(33, 65));
const issuerIdHex = bytesToHex(fieldToBytes32(issuerId));

run([
  "contract",
  "invoke",
  "--id",
  contractId,
  "--source-account",
  adminSecret,
  ...networkArgs,
  "--send",
  "yes",
  "--",
  "add_issuer",
  "--issuer_id",
  issuerIdHex,
]);

console.log(`issuer_id ${issuerIdHex}`);
console.log("Deploy finished. Record these IDs in docs/TESTNET.md.");
