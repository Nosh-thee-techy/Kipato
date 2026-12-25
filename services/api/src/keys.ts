import { Keypair } from "@stellar/stellar-sdk";
import { bytesToHex, hexToBytes } from "@kipato/core";

export function rawSecretFromStellar(secret: string): Uint8Array {
  return Uint8Array.from(Keypair.fromSecret(secret).rawSecretKey());
}

export function rawPublicFromStellar(secret: string): string {
  return bytesToHex(Uint8Array.from(Keypair.fromSecret(secret).rawPublicKey()));
}

export function requireSecret(name: string, value: string): string {
  if (!value) throw new Error(`${name} is not set. Run npm run setup.`);
  return value;
}

export { hexToBytes };
