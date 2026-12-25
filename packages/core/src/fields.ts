/** Split a 32-byte value into two big-endian 16-byte Field strings. */
export function bytes32ToFieldPair(bytes: Uint8Array): [string, string] {
  if (bytes.length !== 32) throw new Error("expected 32 bytes");
  return [bytesToField(bytes.subarray(0, 16)), bytesToField(bytes.subarray(16, 32))];
}

export function bytesToField(bytes: Uint8Array): string {
  let value = 0n;
  for (const byte of bytes) value = (value << 8n) + BigInt(byte);
  return value.toString();
}

export function fieldToBytes32(field: string | bigint): Uint8Array {
  let value = BigInt(field);
  const out = new Uint8Array(32);
  for (let i = 31; i >= 0; i -= 1) {
    out[i] = Number(value & 0xffn);
    value >>= 8n;
  }
  return out;
}

export function monthId(month: string): number {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error("month must be YYYY-MM");
  return Number(month.slice(0, 4)) * 100 + Number(month.slice(5, 7));
}

export function nextMonthId(yyyymm: number): number {
  const year = Math.floor(yyyymm / 100);
  const month = yyyymm % 100;
  return month === 12 ? (year + 1) * 100 + 1 : year * 100 + month + 1;
}

export function concatPublicInputs(fields: string[]): Uint8Array {
  const out = new Uint8Array(fields.length * 32);
  for (let i = 0; i < fields.length; i += 1) {
    out.set(fieldToBytes32(fields[i]!), i * 32);
  }
  return out;
}
