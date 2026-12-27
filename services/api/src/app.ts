import cors from "cors";
import express, { type Express, type Request, type Response } from "express";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Keypair } from "@stellar/stellar-sdk";
import {
  SIMULATED_ISSUER_LABEL,
  bytesToHex,
  hexToBytes,
  randomBytes,
  repoFile,
  signMonthlyTotals,
  testnetExplorerTxUrl,
  type SignedIncome,
} from "@kipato/core";
import { resolveCriteria, screenApplicants } from "./agent.js";
import { findVerifyTxHash, readReceipt, readTrusted, verifyOnChain, type IncomeProofBundle } from "./chain.js";
import { env } from "./env.js";
import { requireSecret } from "./keys.js";
import { mountPayment, paymentConfigured } from "./payment.js";
import { proveIncome, type ProveResult } from "./prover.js";

const samplesDir = repoFile("samples");
const usedPayments = new Set<string>();
const hits = new Map<string, { count: number; resetAt: number }>();
const receiptCache = new Map<string, { expiresAt: number; body: unknown }>();
const publishedTx = new Map<string, string>();
const holdersFile = join(dirname(fileURLToPath(import.meta.url)), "../.published-holders.json");
const publishedHolder = new Map<string, string>([
  ["e14a5b8e10085e6aca556092ae278977868c1ee19a75a18ea31bf86846566609", "Wanjiru Njeri"],
  ["6971832a4fcf9f5af85b64c82dce7d62220b77aeacbda2cb6176490a74d6f833", "Wanjiru Njeri"],
]);

function cleanHolderName(value: unknown): string | null {
  const name = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!name || name.length > 60) return null;
  if (!/^[\p{L}][\p{L} .'-]*$/u.test(name)) return null;
  return name;
}

function loadHolders() {
  try {
    if (!existsSync(holdersFile)) return;
    const parsed = JSON.parse(readFileSync(holdersFile, "utf8")) as Record<string, string>;
    for (const [nonce, name] of Object.entries(parsed)) {
      const clean = cleanHolderName(name);
      if (/^[0-9a-f]{64}$/.test(nonce) && clean) publishedHolder.set(nonce, clean);
    }
  } catch {
    // A missing file only means older receipts may have no attached name.
  }
}

function saveHolders() {
  writeFileSync(holdersFile, `${JSON.stringify(Object.fromEntries(publishedHolder), null, 2)}\n`);
}

loadHolders();

export type AppOptions = {
  requirePayment?: boolean;
};

function rateLimit(ip: string): boolean {
  const now = Date.now();
  const current = hits.get(ip);
  if (!current || current.resetAt < now) {
    hits.set(ip, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  current.count += 1;
  return current.count <= 20;
}

export async function createApp(options: AppOptions = {}): Promise<Express> {
  const app = express();
  app.set("trust proxy", 1);
  app.use(cors());
  app.use(express.json({ limit: "512kb" }));

  const requirePayment = options.requirePayment ?? true;
  if (requirePayment) {
    if (!paymentConfigured()) {
      app.use("/v1/check", (_req, res) => {
        res.status(503).json({
          error: "payment_unconfigured",
          message: "PAYEE_PUBLIC and FACILITATOR_URL are required for paid checks.",
        });
      });
    } else {
      mountPayment(app);
    }
  }

  app.get("/health", (_req, res) => {
    res.json({
      ok: true,
      simulatedIssuer: true,
      contractId: env.contractId || null,
      priceUsd: env.priceUsd,
      payment: requirePayment && paymentConfigured() ? "live" : "off",
    });
  });

  app.get("/samples/:name", (req, res) => {
    const allowed = new Set([
      "amina-statement.txt",
      "brian-statement.txt",
      "chebet-statement.txt",
      "wanjiru-statement.txt",
      "wanjiru-orders.txt",
    ]);
    const name = req.params.name ?? "";
    if (!allowed.has(name)) {
      res.status(404).json({ error: "unknown sample" });
      return;
    }
    res.type("text/plain").send(readFileSync(join(samplesDir, name), "utf8"));
  });

  app.post("/v1/wallet-bytes", async (req, res) => {
    try {
      const publicKey = String(req.body?.publicKey ?? "");
      const raw = Keypair.fromPublicKey(publicKey).rawPublicKey();
      res.json({ walletHex: bytesToHex(Uint8Array.from(raw)) });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "wallet bytes failed" });
    }
  });

  app.post("/v1/wallet", async (_req, res) => {
    try {
      // Create a testnet wallet in the browser flow. Friendbot funds XLM only.
      const keypair = Keypair.random();
      const funded = await fetch(`${env.friendbot}?addr=${keypair.publicKey()}`);
      if (!funded.ok) throw new Error("friendbot funding failed");
      res.json({
        publicKey: keypair.publicKey(),
        note: "Testnet only. This wallet binds the proof. The secret is not returned.",
      });
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "wallet failed" });
    }
  });

  app.post("/v1/challenge", (_req, res) => {
    // Single-use challenge nonce. The proof is bound to this value.
    res.json({
      nonceHex: bytesToHex(randomBytes(32)),
      expiry: String(Math.floor(Date.now() / 1000) + 60 * 60),
    });
  });

  app.post("/v1/issue", async (req: Request, res: Response) => {
    try {
      const months = parseMonths(req.body?.months);
      const wallet = hexToBytes(String(req.body?.walletHex ?? ""));
      const nonce = hexToBytes(String(req.body?.nonceHex ?? ""));
      const expiry = BigInt(req.body?.expiry ?? "0");
      const thresholdKes = BigInt(req.body?.thresholdKes ?? "0");
      if (wallet.length !== 32 || nonce.length !== 32) throw new Error("wallet and nonce must be 32 bytes");
      const secretHex = requireSecret("ISSUER_SECRET", env.issuerSecret);
      const signed = await signMonthlyTotals(
        months,
        wallet,
        nonce,
        expiry,
        thresholdKes,
        hexToBytes(secretHex),
      );
      res.json(serializeSigned(signed));
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "issue failed" });
    }
  });

  app.post("/v1/prove", async (req: Request, res: Response) => {
    try {
      const signed = deserializeSigned(req.body?.signed);
      const proof = await proveIncome({
        signed,
        walletHex: String(req.body?.walletHex ?? ""),
        nonceHex: String(req.body?.nonceHex ?? ""),
        expiry: String(req.body?.expiry ?? ""),
        thresholdKes: String(req.body?.thresholdKes ?? ""),
      });
      res.json({
        proof,
        note: "The proving service saw monthly totals, not the raw statement.",
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "prove failed" });
    }
  });

  app.post("/v1/agent/criteria", async (req: Request, res: Response) => {
    try {
      const criteria = String(req.body?.criteria ?? "");
      const mode = req.body?.mode === "llm" ? "llm" : "rule-based";
      const resolved = await resolveCriteria(criteria, mode);
      res.json({
        criteria,
        mode: resolved.mode,
        parsed: {
          thresholdKes: resolved.parsed.thresholdKes.toString(),
          nMonths: resolved.parsed.nMonths,
        },
        simulatedIssuer: true,
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "criteria parse failed" });
    }
  });

  app.post("/v1/agent/screen", async (req: Request, res: Response) => {
    try {
      const criteria = String(req.body?.criteria ?? "3x rent of 15000 for 3 months");
      const applicants = Array.isArray(req.body?.applicants) ? req.body.applicants : [];
      const mode = req.body?.mode === "llm" ? "llm" : "rule-based";
      const proto = String(req.headers["x-forwarded-proto"] ?? req.protocol ?? "http");
      const host = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? `127.0.0.1:${env.apiPort}`);
      const result = await screenApplicants(criteria, applicants, `${proto}://${host}`, mode);
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "screen failed" });
    }
  });

  app.get("/v1/receipt/:nonce", async (req, res) => {
    try {
      const nonceHex = String(req.params.nonce ?? "").toLowerCase();
      // A nonce is 32 bytes. Anything else cannot be a receipt key.
      if (!/^[0-9a-f]{64}$/.test(nonceHex)) {
        res.status(400).json({ error: "nonce must be 32 bytes of hex" });
        return;
      }
      const cached = receiptCache.get(nonceHex);
      if (cached && cached.expiresAt > Date.now()) {
        res.json(cached.body);
        return;
      }
      const receipt = await readReceipt(nonceHex);
      if (!receipt) {
        res.status(404).json({ error: "not found", nonceHex });
        return;
      }
      const issuerTrusted = await readTrusted(receipt.issuerIdHex);
      let txHash = publishedTx.get(nonceHex) ?? null;
      if (!txHash) {
        try {
          txHash = await findVerifyTxHash(receipt);
          if (txHash) publishedTx.set(nonceHex, txHash);
        } catch {
          txHash = null;
        }
      }
      const body = {
        ...receipt,
        nonceHex,
        issuerTrusted,
        simulatedIssuer: true,
        issuerLabel: "SIMULATED issuer",
        contractId: env.contractId,
        txHash,
        explorer: txHash ? testnetExplorerTxUrl(txHash) : null,
        learned: "pass for the threshold, the month count, and who signed the data",
        hidden: "the statement, clients, balances and exact monthly amounts",
        holderName: publishedHolder.get(nonceHex) ?? null,
      };
      receiptCache.set(nonceHex, { expiresAt: Date.now() + 30_000, body });
      res.json(body);
    } catch (error) {
      res.status(500).json({ error: error instanceof Error ? error.message : "receipt read failed" });
    }
  });

  app.post("/v1/publish", async (req, res) => {
    try {
      const ip = req.ip ?? "unknown";
      if (!rateLimit(ip)) {
        res.status(429).json({ error: "rate limit" });
        return;
      }
      const proof = req.body?.proof as ProveResult;
      if (!proof?.nonceHex || !proof.proofHex) {
        res.status(400).json({ error: "proof is required" });
        return;
      }
      const bundle: IncomeProofBundle = {
        expectedWalletHex: String(req.body?.expectedWalletHex ?? proof.walletHex),
        walletHex: proof.walletHex,
        thresholdKes: proof.thresholdKes,
        nMonths: proof.nMonths,
        firstMonth: proof.firstMonth,
        issuerIdHex: proof.issuerIdHex,
        nonceHex: proof.nonceHex,
        expiry: proof.expiry,
        proofHex: proof.proofHex,
        publicInputsHex: proof.publicInputsHex,
      };
      // The service pays the testnet fee so a landlord can open a link with no wallet.
      const chain = await verifyOnChain(bundle);
      publishedTx.set(proof.nonceHex, chain.txHash);
      const holderName = cleanHolderName(req.body?.holderName);
      if (holderName) {
        publishedHolder.set(proof.nonceHex, holderName);
        saveHolders();
      }
      receiptCache.delete(proof.nonceHex);
      const proto = String(req.headers["x-forwarded-proto"] ?? req.protocol ?? "http");
      const host = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? `127.0.0.1:${process.env.WEB_PORT ?? "5173"}`);
      const linkParams = new URLSearchParams({ tx: chain.txHash });
      if (holderName) linkParams.set("name", holderName);
      res.json({
        nonceHex: proof.nonceHex,
        txHash: chain.txHash,
        explorer: chain.explorer,
        holderName,
        link: `${proto}://${host}/p/${proof.nonceHex}?${linkParams.toString()}`,
        simulatedIssuer: true,
      });
    } catch (error) {
      res.status(400).json({ error: error instanceof Error ? error.message : "publish failed" });
    }
  });

  app.post("/v1/verify", (req, res) => {
    void handleCheck(req, res, false);
  });

  app.post("/v1/check", (req, res) => {
    void handleCheck(req, res, requirePayment);
  });

  return app;
}

async function handleCheck(req: Request, res: Response, paid: boolean) {
  try {
    const ip = req.ip ?? "unknown";
    if (!rateLimit(ip)) {
      res.status(429).json({ error: "rate limit" });
      return;
    }
    const proof = req.body?.proof as ProveResult;
    if (paid) {
      const paymentId = String(req.headers["payment-signature"] ?? req.headers["x-payment"] ?? proof.nonceHex);
      // One proof per payment / nonce.
      if (usedPayments.has(paymentId)) {
        res.status(409).json({ error: "payment or nonce already used" });
        return;
      }
      usedPayments.add(paymentId);
    }
    const bundle: IncomeProofBundle = {
      expectedWalletHex: String(req.body?.expectedWalletHex ?? proof.walletHex),
      walletHex: proof.walletHex,
      thresholdKes: proof.thresholdKes,
      nMonths: proof.nMonths,
      firstMonth: proof.firstMonth,
      issuerIdHex: proof.issuerIdHex,
      nonceHex: proof.nonceHex,
      expiry: proof.expiry,
      proofHex: proof.proofHex,
      publicInputsHex: proof.publicInputsHex,
    };
    const chain = await verifyOnChain(bundle);
    res.json({
      pass: chain.pass,
      thresholdKes: proof.thresholdKes,
      nMonths: proof.nMonths,
      issuerLabel: proof.issuerLabel ?? SIMULATED_ISSUER_LABEL,
      txHash: chain.txHash,
      explorer: chain.explorer,
      contractId: env.contractId,
      learned: "pass or fail for the threshold, and who signed the underlying data",
    });
  } catch (error) {
    res.status(500).json({ error: error instanceof Error ? error.message : "check failed" });
  }
}

function parseMonths(value: unknown): { month: string; amountKes: bigint }[] {
  if (!Array.isArray(value) || value.length === 0) throw new Error("months are required");
  return value.map((item) => {
    const month = String(item?.month ?? "");
    const amountKes = BigInt(item?.amountKes ?? "");
    if (!/^\d{4}-\d{2}$/.test(month)) throw new Error("month must be YYYY-MM");
    if (amountKes < 0n) throw new Error("amountKes must be a whole number");
    return { month, amountKes };
  });
}

function serializeSigned(signed: SignedIncome) {
  return {
    ...signed,
    months: signed.months.map((month) => ({
      month: month.month,
      amountKes: month.amountKes.toString(),
    })),
  };
}

function deserializeSigned(value: SignedIncome & { months: { month: string; amountKes: string }[] }): SignedIncome {
  return {
    ...value,
    simulated: true,
    months: value.months.map((month) => ({
      month: month.month,
      amountKes: BigInt(month.amountKes),
    })),
  };
}
