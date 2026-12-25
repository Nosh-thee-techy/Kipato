import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Noir } from "@noir-lang/noir_js";
import { fieldToBytes32 } from "./fields.js";

const circuitPath = join(dirname(fileURLToPath(import.meta.url)), "../../../circuits/hash/target/hash.json");

let noirPromise: Promise<Noir> | null = null;

async function hashNoir(): Promise<Noir> {
  if (!noirPromise) {
    const circuit = JSON.parse(readFileSync(circuitPath, "utf8"));
    noirPromise = Promise.resolve(new Noir(circuit));
  }
  return noirPromise;
}

/** Poseidon2 digest matching the Noir income circuit. */
export async function poseidon2(fields: Array<string | number | bigint>): Promise<bigint> {
  if (fields.length > 32) throw new Error("Poseidon2 helper accepts at most 32 fields");
  const inputs = Array.from({ length: 32 }, (_, i) => (i < fields.length ? String(fields[i]) : "0"));
  const noir = await hashNoir();
  const { returnValue } = await noir.execute({ inputs, len: fields.length });
  return BigInt(String(returnValue));
}

export async function poseidon2Bytes(fields: Array<string | number | bigint>): Promise<Uint8Array> {
  return fieldToBytes32(await poseidon2(fields));
}
