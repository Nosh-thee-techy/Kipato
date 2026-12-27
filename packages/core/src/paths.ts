import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/** Find a repo file from source, compiled output, or the process working directory. */
export function repoFile(...parts: string[]): string {
  const here = dirname(fileURLToPath(import.meta.url));
  const candidates = [
    join(process.cwd(), ...parts),
    join(here, "../../..", ...parts),
    join(here, "../../../..", ...parts),
  ];
  const found = candidates.find((path) => existsSync(path));
  if (!found) throw new Error(`Missing ${parts.join("/")}`);
  return found;
}
