// Start the API and the web app. One command for a local demo.
// The issuer is simulated. The raw statement is never accepted by the API.

import { spawn } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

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

start("npm", ["run", "start", "--workspace=@kipato/api"]);
start("npm", ["run", "dev", "--workspace=@kipato/web"]);
console.log("Kipato API http://127.0.0.1:8787");
console.log("Kipato web http://127.0.0.1:5173");
