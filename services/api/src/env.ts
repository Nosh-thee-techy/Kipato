import { config } from "dotenv";
import { resolve } from "node:path";

config({ path: resolve(process.cwd(), "../../.env") });
config({ path: resolve(process.cwd(), ".env") });
config();

export const env = {
  network: process.env.STELLAR_NETWORK ?? "stellar:testnet",
  horizon: (process.env.HORIZON_URL ?? "https://horizon-testnet.stellar.org").replace(/\/$/, ""),
  rpc: process.env.SOROBAN_RPC_URL ?? "https://soroban-testnet.stellar.org",
  friendbot: process.env.FRIENDBOT_URL ?? "https://friendbot.stellar.org",
  facilitator: process.env.FACILITATOR_URL ?? "https://x402.org/facilitator",
  priceUsd: process.env.PRICE_USD ?? "0.01",
  spendCapCents: Number(process.env.AGENT_SPEND_CAP_CENTS ?? "10"),
  issuerSecret: process.env.ISSUER_SECRET ?? "",
  proverSecret: process.env.PROVER_SECRET ?? "",
  deployerSecret: process.env.DEPLOYER_SECRET ?? "",
  agentSecret: process.env.AGENT_SECRET ?? "",
  payeeSecret: process.env.PAYEE_SECRET ?? "",
  payeePublic: process.env.PAYEE_PUBLIC ?? "",
  contractId: process.env.CONTRACT_ID ?? "",
  usdcContract: process.env.USDC_CONTRACT ?? "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
  usdcIssuer: process.env.USDC_ISSUER ?? "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5",
  apiPort: Number(process.env.API_PORT ?? "8787"),
};
