// Deploy the income UltraHonk verifier and the income-proof contract.
// Contract IDs are printed only after the transactions succeed.
// Secrets stay in .env.
// A fresh clone is missing the verification key and the verifier wasm.
// This script generates or builds those pieces, and finds or downloads Stellar CLI.

import { spawnSync } from "node:child_process";
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { Keypair } from "@stellar/stellar-sdk";
import { secp256k1 } from "@noble/curves/secp256k1";
import { bytesToHex, hexToBytes } from "../packages/core/src/bytes.ts";
import { fieldToBytes32 } from "../packages/core/src/fields.ts";
import { issuerIdFromPublicKey } from "../packages/core/src/issuer.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = join(root, ".env");
const STELLAR_CLI_VERSION = "30.1.0";
const VERIFIER_TAG = "ultrahonk_soroban_verifier-v0.2.0-beta.1";
const verifierDir = join(root, ".toolchain-dl", "rs-soroban-ultrahonk");
const verifierWasm = join(verifierDir, "target", "wasm32v1-none", "release", "rs_soroban_ultrahonk.wasm");
const vkPath = join(root, "circuits/income/target/vk");
const cliDir = join(root, ".toolchain-dl", "stellar-cli");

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

function runCommand(command, args, options = {}) {
  const result = spawnSync(command, args, {
    cwd: options.cwd ?? root,
    encoding: "utf8",
    env: { ...process.env, ...(options.env ?? {}) },
    stdio: options.stdio ?? "pipe",
    shell: options.shell ?? false,
  });
  if (result.status !== 0) {
    throw new Error(redact(`${command} ${args.join(" ")}\n${result.stdout ?? ""}\n${result.stderr ?? ""}\n${result.error ?? ""}`));
  }
  return `${result.stdout ?? ""}${result.stderr ?? ""}`.trim();
}

function which(binary) {
  const finder = process.platform === "win32" ? "where" : "which";
  const result = spawnSync(finder, [binary], { encoding: "utf8" });
  if (result.status !== 0) return "";
  return result.stdout.split(/\r?\n/).map((line) => line.trim()).find((line) => line && existsSync(line)) ?? "";
}

function listDirs(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => join(dir, entry.name));
}

let windowsBuildEnv = {};

function ensureWindowsLinkerEnv() {
  if (process.platform !== "win32") return;
  const currentLib = process.env.LIB ?? "";
  if (currentLib.split(";").some((dir) => dir && existsSync(join(dir, "msvcrt.lib")))) return;

  const msvcMatches = [];
  for (const studioRoot of [
    "C:\\Program Files\\Microsoft Visual Studio",
    "C:\\Program Files (x86)\\Microsoft Visual Studio",
  ]) {
    for (const yearDir of listDirs(studioRoot)) {
      for (const editionDir of listDirs(yearDir)) {
        for (const versionDir of listDirs(join(editionDir, "VC", "Tools", "MSVC"))) {
          const libDir = join(versionDir, "lib", "x64");
          if (existsSync(join(libDir, "msvcrt.lib"))) {
            msvcMatches.push({
              libDir,
              includeDir: join(versionDir, "include"),
              binDir: join(versionDir, "bin", "HostX64", "x64"),
            });
          }
        }
      }
    }
  }

  const kitRoot = "C:\\Program Files (x86)\\Windows Kits\\10";
  const kitVersion = listDirs(join(kitRoot, "Lib")).at(-1);
  const msvc = msvcMatches.at(-1);
  if (!msvc || !kitVersion) return;

  windowsBuildEnv = {
    LIB: [msvc.libDir, join(kitVersion, "ucrt", "x64"), join(kitVersion, "um", "x64")].join(";"),
    INCLUDE: [
      msvc.includeDir,
      join(kitRoot, "Include", kitVersion.split(/[/\\]/).at(-1), "ucrt"),
      join(kitRoot, "Include", kitVersion.split(/[/\\]/).at(-1), "um"),
      join(kitRoot, "Include", kitVersion.split(/[/\\]/).at(-1), "shared"),
    ].join(";"),
    PATH: `${msvc.binDir};${process.env.PATH ?? ""}`,
  };
  Object.assign(process.env, windowsBuildEnv);
  console.log(`using MSVC libs from ${msvc.libDir}`);
}

function findFile(dir, name) {
  if (!existsSync(dir)) return "";
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const path = join(dir, entry.name);
    if (entry.isFile() && entry.name === name) return path;
    if (entry.isDirectory()) {
      const nested = findFile(path, name);
      if (nested) return nested;
    }
  }
  return "";
}

function stellarAsset() {
  const arch = process.arch === "arm64" ? "aarch64" : "x86_64";
  if (process.platform === "win32") return `stellar-cli-${STELLAR_CLI_VERSION}-${arch}-pc-windows-msvc.tar.gz`;
  if (process.platform === "darwin") return `stellar-cli-${STELLAR_CLI_VERSION}-${arch}-apple-darwin.tar.gz`;
  return `stellar-cli-${STELLAR_CLI_VERSION}-${arch}-unknown-linux-gnu.tar.gz`;
}

async function download(url, dest) {
  const response = await fetch(url);
  if (!response.ok || !response.body) throw new Error(`download failed ${response.status} ${url}`);
  await pipeline(response.body, createWriteStream(dest));
}

async function ensureStellar() {
  const candidates = [
    process.env.STELLAR_BIN,
    which("stellar"),
    join(cliDir, process.platform === "win32" ? "stellar.exe" : "stellar"),
    findFile(cliDir, process.platform === "win32" ? "stellar.exe" : "stellar"),
    "C:\\Program Files (x86)\\Stellar CLI\\stellar.exe",
    "C:\\Program Files\\Stellar CLI\\stellar.exe",
    join(process.env.LOCALAPPDATA ?? "", "stellar-cli-30.1.0", "stellar.exe"),
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }

  mkdirSync(cliDir, { recursive: true });
  const asset = stellarAsset();
  const archive = join(cliDir, asset);
  const url = `https://github.com/stellar/stellar-cli/releases/download/v${STELLAR_CLI_VERSION}/${asset}`;
  console.log(`downloading Stellar CLI ${STELLAR_CLI_VERSION}`);
  await download(url, archive);
  if (!existsSync(archive) || statSync(archive).size < 1_000_000) {
    throw new Error(`Stellar CLI download was incomplete: ${archive}`);
  }
  runCommand("tar", ["-xf", archive, "-C", cliDir]);
  const extracted = findFile(cliDir, process.platform === "win32" ? "stellar.exe" : "stellar");
  if (!extracted) throw new Error("Stellar CLI archive did not contain the stellar binary");
  return extracted;
}

function ensureWasmTarget() {
  const listed = spawnSync("rustup", ["target", "list", "--installed"], { encoding: "utf8" });
  if (listed.status !== 0) {
    throw new Error("Rust is required to build the Soroban contracts. Install rustup, then rerun npm run deploy.");
  }
  if (!listed.stdout.split(/\r?\n/).includes("wasm32v1-none")) {
    console.log("installing wasm32v1-none");
    runCommand("rustup", ["target", "add", "wasm32v1-none"], { stdio: "inherit" });
  }
}

function ensureVk() {
  if (existsSync(vkPath)) return;
  console.log("income verification key missing; running prove:income");
  runCommand(process.execPath, [join(root, "scripts", "prove-income.mjs")], { stdio: "inherit" });
  if (!existsSync(vkPath)) throw new Error("prove:income did not write circuits/income/target/vk");
}

function toWslPath(winPath) {
  const normalized = winPath.replaceAll("\\", "/");
  const match = normalized.match(/^([A-Za-z]):\/(.*)$/);
  if (!match) throw new Error(`Cannot convert path for WSL: ${winPath}`);
  return `/mnt/${match[1].toLowerCase()}/${match[2]}`;
}

function cargoBuildWasm({ cwd, targetDir, manifestPath, packageName }) {
  const cargoArgs = ["build", "--target", "wasm32v1-none", "--release"];
  if (manifestPath) cargoArgs.push("--manifest-path", manifestPath);
  if (packageName) cargoArgs.push("-p", packageName);
  try {
    runCommand("cargo", cargoArgs, {
      cwd,
      env: { ...windowsBuildEnv, CARGO_TARGET_DIR: targetDir, STELLAR_CLI_VERSION },
      stdio: "inherit",
    });
    return;
  } catch (error) {
    if (process.platform !== "win32") throw error;
    console.log("native cargo wasm build failed; retrying in WSL Ubuntu");
  }
  const extra = [
    manifestPath ? `--manifest-path ${manifestPath.replaceAll("\\", "/")}` : "",
    packageName ? `-p ${packageName}` : "",
  ].filter(Boolean).join(" ");
  runCommand("wsl", [
    "-d",
    "Ubuntu",
    "--",
    "bash",
    "-lc",
    `source "$HOME/.cargo/env" && cd '${toWslPath(cwd)}' && STELLAR_CLI_VERSION='${STELLAR_CLI_VERSION}' CARGO_TARGET_DIR='${toWslPath(targetDir)}' cargo build --target wasm32v1-none --release ${extra}`,
  ], { stdio: "inherit" });
}

function ensureVerifierWasm() {
  if (existsSync(verifierWasm)) return;
  mkdirSync(join(root, ".toolchain-dl"), { recursive: true });
  if (!existsSync(join(verifierDir, "Cargo.toml"))) {
    console.log(`cloning rs-soroban-ultrahonk ${VERIFIER_TAG}`);
    runCommand("git", [
      "clone",
      "--depth",
      "1",
      "--branch",
      VERIFIER_TAG,
      "https://github.com/NethermindEth/rs-soroban-ultrahonk.git",
      verifierDir,
    ], { stdio: "inherit" });
  }
  console.log("building UltraHonk verifier wasm");
  cargoBuildWasm({
    cwd: verifierDir,
    targetDir: join(verifierDir, "target"),
    packageName: "rs-soroban-ultrahonk",
  });
  if (!existsSync(verifierWasm)) throw new Error("UltraHonk verifier wasm was not produced");
}

function lastContractId(text) {
  const ids = String(text).match(/C[A-Z0-9]{55}/g);
  return ids?.at(-1) ?? "";
}

let stellar = "";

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

function runAllowing(args, allowed) {
  try {
    return run(args);
  } catch (error) {
    const message = String(error);
    if (allowed.some((pattern) => message.includes(pattern))) {
      console.log(`already done: ${args.filter((arg) => !arg.startsWith("-") && !/^S[A-Z2-7]{55}$/.test(arg)).slice(-2).join(" ")}`);
      return "";
    }
    throw error;
  }
}

const networkArgs = [
  "--rpc-url",
  "https://soroban-testnet.stellar.org",
  "--network-passphrase",
  "Test SDF Network ; September 2015",
];

if (!existsSync(envPath)) throw new Error("Run npm run setup first.");

const env = parseEnv(readFileSync(envPath, "utf8"));
if (!env.DEPLOYER_SECRET) throw new Error("DEPLOYER_SECRET is missing from .env");
if (!env.ISSUER_SECRET) throw new Error("ISSUER_SECRET is missing from .env");

stellar = await ensureStellar();
console.log(`stellar ${stellar}`);
ensureWasmTarget();
ensureWindowsLinkerEnv();
ensureVk();
ensureVerifierWasm();

const deployer = Keypair.fromSecret(env.DEPLOYER_SECRET);
console.log(`deployer ${deployer.publicKey()}`);

console.log("building income-proof wasm");
cargoBuildWasm({
  cwd: root,
  targetDir: join(root, "contracts/income_proof/target"),
  manifestPath: "contracts/income_proof/Cargo.toml",
});

const incomeWasm = [
  join(root, "contracts/income_proof/target/wasm32v1-none/release/income_proof.wasm"),
  join(root, "target/wasm32v1-none/release/income_proof.wasm"),
].find((path) => existsSync(path));
if (!incomeWasm) throw new Error("income_proof.wasm was not produced");

let verifierId = env.VERIFIER_CONTRACT_ID;
if (!verifierId) {
  // Flavour 1 is the ZK UltraHonk verifier. The VK is fixed at deploy.
  const deployOut = run([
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
  verifierId = lastContractId(deployOut);
  if (!verifierId) throw new Error(`verifier deploy did not return a contract ID:\n${redact(deployOut)}`);
  writeEnvValue("VERIFIER_CONTRACT_ID", verifierId);
  console.log(`verifier ${verifierId}`);
}

let contractId = env.CONTRACT_ID;
if (!contractId) {
  const deployOut = run([
    "contract",
    "deploy",
    "--wasm",
    incomeWasm,
    "--source-account",
    env.DEPLOYER_SECRET,
    ...networkArgs,
  ]);
  contractId = lastContractId(deployOut);
  if (!contractId) throw new Error(`income-proof deploy did not return a contract ID:\n${redact(deployOut)}`);
  writeEnvValue("CONTRACT_ID", contractId);
  console.log(`income_proof ${contractId}`);
}

const adminSecret = env.ADMIN_SECRET || env.DEPLOYER_SECRET;
const admin = Keypair.fromSecret(adminSecret);

runAllowing([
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
], ["AlreadyInitialized", "Error(Contract, #2)"]);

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
