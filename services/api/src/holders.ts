import {
  Horizon,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { cleanHolderName } from "@kipato/core";
import { env } from "./env.js";

const SEED_HOLDERS: Record<string, string> = {
  e14a5b8e10085e6aca556092ae278977868c1ee19a75a18ea31bf86846566609: "Wanjiru Njeri",
  "6971832a4fcf9f5af85b64c82dce7d62220b77aeacbda2cb6176490a74d6f833": "Wanjiru Njeri",
};

export type HolderStore = {
  read(nonceHex: string): Promise<string | null>;
  write(nonceHex: string, name: string): Promise<void>;
};

export function seededHolderName(nonceHex: string): string | null {
  return SEED_HOLDERS[nonceHex] ?? null;
}

export function createMemoryHolderStore(seed: Record<string, string> = SEED_HOLDERS): HolderStore {
  const names = new Map<string, string>(Object.entries(seed));
  return {
    async read(nonceHex) {
      return names.get(nonceHex) ?? null;
    },
    async write(nonceHex, name) {
      const clean = cleanHolderName(name);
      if (clean) names.set(nonceHex, clean);
    },
  };
}

function decodeDataValue(value: string | undefined): string | null {
  if (!value) return null;
  try {
    return cleanHolderName(Buffer.from(value, "base64").toString("utf8"));
  } catch {
    return cleanHolderName(value);
  }
}

async function readChainHolderName(nonceHex: string): Promise<string | null> {
  if (!env.deployerSecret) return null;
  const source = Keypair.fromSecret(env.deployerSecret);
  const server = new Horizon.Server(env.horizon);
  const account = await server.loadAccount(source.publicKey());
  return decodeDataValue(account.data_attr[nonceHex]);
}

async function writeChainHolderName(nonceHex: string, name: string): Promise<void> {
  if (!env.deployerSecret) return;
  const source = Keypair.fromSecret(env.deployerSecret);
  const server = new Horizon.Server(env.horizon);
  const account = await server.loadAccount(source.publicKey());
  const tx = new TransactionBuilder(account, {
    fee: "100000",
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(Operation.manageData({ name: nonceHex, value: name }))
    .setTimeout(30)
    .build();
  tx.sign(source);
  await server.submitTransaction(tx);
}

const memory = createMemoryHolderStore();

/** Read a holder name from memory, chain data, then the demo seed. */
export async function loadHolderName(nonceHex: string): Promise<string | null> {
  const cached = await memory.read(nonceHex);
  if (cached) return cached;
  try {
    const chained = await readChainHolderName(nonceHex);
    if (chained) {
      await memory.write(nonceHex, chained);
      return chained;
    }
  } catch {
    // A chain read miss still allows the seeded demo names.
  }
  return seededHolderName(nonceHex);
}

/** Keep the name in memory and write it to the deployer account so a restart can recover it. */
export async function saveHolderName(nonceHex: string, name: string): Promise<void> {
  const clean = cleanHolderName(name);
  if (!clean) return;
  await memory.write(nonceHex, clean);
  try {
    await writeChainHolderName(nonceHex, clean);
  } catch {
    // The passport can still show the in-memory name for this process.
  }
}

export { cleanHolderName };
