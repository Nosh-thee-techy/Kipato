// Start the API and the web app. One command for a local demo.
// The issuer is simulated. The raw statement is never accepted by the API.

import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = join(root, ".env");
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

if (!existsSync(envPath)) {
  console.error("Run npm run setup first.");
  process.exit(1);
}

const envText = readFileSync(envPath, "utf8");
if (!/^CONTRACT_ID=C[A-Z0-9]{55}$/m.test(envText)) {
  console.error("CONTRACT_ID is not set. Run npm run deploy first.");
  process.exit(1);
}

function start(command, args) {
  const child = spawn(command, args, {
    cwd: root,
    stdio: "inherit",
    shell: true,
  });
  child.on("exit", (code) => {
    if (code) process.exit(code);
  });
  return child;
}

start(npm, ["run", "start", "--workspace=@kipato/api"]);
start(npm, ["run", "dev", "--workspace=@kipato/web"]);
console.log("Kipato API http://127.0.0.1:8787");
console.log("Kipato web http://127.0.0.1:5173");
