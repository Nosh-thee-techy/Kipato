/** All money is stored as integer cents. 1 KES = 100 cents. Never use floats. */

export function parseKesToCents(raw: string): bigint | null {
  const cleaned = raw.replace(/,/g, "").trim();
  const match = cleaned.match(/^(\d+)(?:\.(\d{1,2}))?$/);
  if (!match) return null;
  const whole = BigInt(match[1] ?? "0");
  const frac = (match[2] ?? "").padEnd(2, "0");
  return whole * 100n + BigInt(frac || "0");
}

export function centsToKesWhole(cents: bigint): bigint {
  return cents / 100n;
}

export function formatKes(cents: bigint): string {
  const sign = cents < 0n ? "-" : "";
  const abs = cents < 0n ? -cents : cents;
  const whole = abs / 100n;
  const frac = abs % 100n;
  const grouped = whole.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (frac === 0n) return `${sign}${grouped}`;
  return `${sign}${grouped}.${frac.toString().padStart(2, "0")}`;
}

export function kesInputToCents(input: string): bigint | null {
  return parseKesToCents(input.replace(/[^\d.,]/g, ""));
}
