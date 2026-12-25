// Build a ZK UltraHonk proof for the toy circuit.
// Native `bb` 6.1.0 crashes on this machine (illegal instruction), so proving
// uses the matching WASM backend in `@aztec-foundation/bb.js` 6.1.0.
// The toy circuit is not the income circuit. It only checks that a Noir proof
// can be produced for Stellar testnet verification.

import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Noir } from "@noir-lang/noir_js";
import { BackendType, Barretenberg, UltraHonkBackend } from "@aztec-foundation/bb.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const circuitDir = path.join(root, "circuits", "toy");
const artifactPath = path.join(circuitDir, "target", "toy.json");
const outDir = path.join(circuitDir, "target");

// Load the compiled circuit written by `nargo execute` / `nargo compile`.
const circuit = JSON.parse(await readFile(artifactPath, "utf8"));

// Read the toy inputs. These are public test values, not secrets.
const proverToml = await readFile(path.join(circuitDir, "Prover.toml"), "utf8");
const secret = proverToml.match(/secret\s*=\s*"(\d+)"/)?.[1];
const publicValue = proverToml.match(/public_value\s*=\s*"(\d+)"/)?.[1];
if (!secret || !publicValue) {
  throw new Error("Prover.toml must set secret and public_value as quoted whole numbers");
}

// Solve the witness. The secret stays in this process; only the proof leaves.
const noir = new Noir(circuit);
const { witness } = await noir.execute({ secret, public_value: publicValue });

// Force the WASM backend. The native binary is not usable on this CPU.
const api = await Barretenberg.new({ backend: BackendType.Wasm });
const backend = new UltraHonkBackend(circuit.bytecode, api);

// `evm` is the ZK Keccak flavour the Soroban verifier expects (`--flavour 1`).
const proofData = await backend.generateProof(witness, { verifierTarget: "evm" });
const vk = await backend.getVerificationKey({ verifierTarget: "evm" });

// Local check before spending a testnet transaction.
const locallyValid = await backend.verifyProof(proofData, { verifierTarget: "evm" });
if (!locallyValid) {
  throw new Error("toy proof failed local UltraHonk verification");
}

await mkdir(outDir, { recursive: true });
await writeFile(path.join(outDir, "proof"), proofData.proof);
await writeFile(path.join(outDir, "vk"), vk);
await writeFile(path.join(outDir, "public_inputs"), flattenPublicInputs(proofData.publicInputs));

console.log("toy proof written");
console.log(`proof_bytes=${proofData.proof.length}`);
console.log(`vk_bytes=${vk.length}`);
console.log(`public_inputs=${proofData.publicInputs.length}`);

await api.destroy();

// Concatenate each public input as a 32-byte big-endian field, which is the
// layout `verify_proof` expects on chain.
function flattenPublicInputs(fields) {
  const out = new Uint8Array(fields.length * 32);
  for (let i = 0; i < fields.length; i += 1) {
    // bb.js may emit decimal or hex field strings. BigInt accepts both.
    const hex = BigInt(fields[i]).toString(16).padStart(64, "0");
    const bytes = Buffer.from(hex, "hex");
    if (bytes.length !== 32) {
      throw new Error(`public input ${i} is not a 32-byte field`);
    }
    out.set(bytes, i * 32);
  }
  return out;
}
