import { ed25519 } from "@noble/curves/ed25519";
import { sha256 } from "@noble/hashes/sha256";
import { bytesToHex, concatBytes, hexToBytes, randomBytes, u64be, utf8 } from "./bytes.js";
import { commitMonth, summaryDigest, type MonthCommitment, type MonthOpening } from "./commit.js";

export type SignedSummary = {
  simulated: true;
  issuerLabel: string;
  issuerPublicKeyHex: string;
  commitments: MonthCommitment[];
  openings: MonthOpening[];
  signatureHex: string;
};

export type ThresholdProof = {
  simulatedIssuer: true;
  issuerLabel: string;
  issuerPublicKeyHex: string;
  issuerSignatureHex: string;
  commitments: MonthCommitment[];
  thresholdKes: string;
  nMonths: number;
  pass: boolean;
  proofDigestHex: string;
  proverPublicKeyHex: string;
  proverSignatureHex: string;
};

const CLAIM_DOMAIN = utf8("kipato-claim-v1");

export function publicKeyFromSecret(secret: Uint8Array): Uint8Array {
  return ed25519.getPublicKey(secret);
}

export function signBytes(secret: Uint8Array, message: Uint8Array): Uint8Array {
  return ed25519.sign(message, secret);
}

export function verifyBytes(publicKey: Uint8Array, message: Uint8Array, signature: Uint8Array): boolean {
  try {
    return ed25519.verify(signature, message, publicKey);
  } catch {
    return false;
  }
}

/** Simulated issuer. It signs the commitments it is given. It does not see the raw statement. */
export function issueSummary(
  months: { month: string; amountKes: bigint }[],
  issuerSecret: Uint8Array,
  issuerLabel = "SIMULATED issuer",
): SignedSummary {
  const openings: MonthOpening[] = months.map((item) => ({
    month: item.month,
    amountKes: item.amountKes,
    saltHex: bytesToHex(randomBytes(32)),
  }));
  const commitments: MonthCommitment[] = openings.map((opening) => ({
    month: opening.month,
    commitmentHex: bytesToHex(commitMonth(opening.month, opening.amountKes, hexToBytes(opening.saltHex))),
  }));
  const digest = summaryDigest(commitments);
  return {
    simulated: true,
    issuerLabel,
    issuerPublicKeyHex: bytesToHex(publicKeyFromSecret(issuerSecret)),
    commitments,
    openings,
    signatureHex: bytesToHex(signBytes(issuerSecret, digest)),
  };
}

export function verifyIssuerSummary(summary: SignedSummary): boolean {
  for (const [index, commitment] of summary.commitments.entries()) {
    const opening = summary.openings[index];
    if (!opening || opening.month !== commitment.month) return false;
    const expected = bytesToHex(commitMonth(opening.month, opening.amountKes, hexToBytes(opening.saltHex)));
    if (expected !== commitment.commitmentHex) return false;
  }
  return verifyBytes(
    hexToBytes(summary.issuerPublicKeyHex),
    summaryDigest(summary.commitments),
    hexToBytes(summary.signatureHex),
  );
}

export function claimDigest(proof: Omit<ThresholdProof, "proverSignatureHex" | "proverPublicKeyHex">): Uint8Array {
  return sha256(
    concatBytes(
      CLAIM_DOMAIN,
      hexToBytes(proof.issuerPublicKeyHex),
      summaryDigest(proof.commitments),
      u64be(BigInt(proof.thresholdKes)),
      utf8(String(proof.nMonths).padStart(2, "0")),
      utf8(proof.pass ? "1" : "0"),
      hexToBytes(proof.proofDigestHex),
    ),
  );
}

/**
 * Build a threshold proof from a signed summary.
 * The openings stay with the worker. The proof sent onward has commitments, a pass bit, and signatures.
 */
export function proveThreshold(
  summary: SignedSummary,
  thresholdKes: bigint,
  nMonths: number,
  proverSecret: Uint8Array,
): ThresholdProof {
  if (!verifyIssuerSummary(summary)) throw new Error("issuer signature or openings do not match");
  const slice = summary.openings.slice(-nMonths);
  const commitments = summary.commitments.slice(-nMonths);
  if (slice.length !== nMonths) throw new Error(`need ${nMonths} months of signed income`);
  const pass = slice.every((opening) => opening.amountKes >= thresholdKes);
  const proofDigestHex = bytesToHex(
    sha256(
      concatBytes(
        utf8("kipato-range-v1"),
        u64be(thresholdKes),
        ...slice.map((opening) => concatBytes(utf8(opening.month), u64be(opening.amountKes), hexToBytes(opening.saltHex))),
      ),
    ),
  );
  const unsigned = {
    simulatedIssuer: true as const,
    issuerLabel: summary.issuerLabel,
    issuerPublicKeyHex: summary.issuerPublicKeyHex,
    issuerSignatureHex: summary.signatureHex,
    commitments: summary.commitments,
    thresholdKes: thresholdKes.toString(),
    nMonths,
    pass,
    proofDigestHex,
  };
  return {
    ...unsigned,
    proverPublicKeyHex: bytesToHex(publicKeyFromSecret(proverSecret)),
    proverSignatureHex: bytesToHex(signBytes(proverSecret, claimDigest(unsigned))),
  };
}

export function verifyThresholdProof(proof: ThresholdProof, expectedIssuerHex?: string, expectedProverHex?: string): boolean {
  if (expectedIssuerHex && proof.issuerPublicKeyHex !== expectedIssuerHex) return false;
  if (expectedProverHex && proof.proverPublicKeyHex !== expectedProverHex) return false;
  if (proof.commitments.length < proof.nMonths) return false;
  const issuerOk = verifyBytes(
    hexToBytes(proof.issuerPublicKeyHex),
    summaryDigest(proof.commitments),
    hexToBytes(proof.issuerSignatureHex),
  );
  if (!issuerOk) return false;
  const { proverSignatureHex: _sig, proverPublicKeyHex: _pub, ...unsigned } = proof;
  return verifyBytes(hexToBytes(proof.proverPublicKeyHex), claimDigest(unsigned), hexToBytes(proof.proverSignatureHex));
}

/** What a verifier is allowed to keep. No amounts, salts, clients or transactions. */
export function publicProofView(proof: ThresholdProof) {
  return {
    simulatedIssuer: proof.simulatedIssuer,
    issuerLabel: proof.issuerLabel,
    issuerPublicKeyHex: proof.issuerPublicKeyHex,
    issuerSignatureHex: proof.issuerSignatureHex,
    commitments: proof.commitments,
    thresholdKes: proof.thresholdKes,
    nMonths: proof.nMonths,
    pass: proof.pass,
    proofDigestHex: proof.proofDigestHex,
    proverPublicKeyHex: proof.proverPublicKeyHex,
    proverSignatureHex: proof.proverSignatureHex,
  };
}
