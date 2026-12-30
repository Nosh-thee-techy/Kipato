/** Clean a worker display name. Invalid names are dropped rather than shown. */
export function cleanHolderName(value: unknown): string | null {
  const name = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!name || name.length > 60) return null;
  if (!/^[\p{L}][\p{L} .'-]*$/u.test(name)) return null;
  return name;
}

/**
 * Passport names come from the server record only.
 * A `?name=` query value is ignored so a shared receipt cannot be relabelled.
 */
export function displayHolderName(serverName: unknown, _queryName?: unknown): string | null {
  return cleanHolderName(serverName);
}
