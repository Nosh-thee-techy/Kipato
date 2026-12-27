import { existsSync } from "node:fs";
import { join } from "node:path";
import express from "express";
import { createApp } from "./services/api/src/app.ts";

async function main() {
  const app = await createApp({ requirePayment: true });
  const dist = join(process.cwd(), "apps/web/dist");

  if (existsSync(dist)) {
    app.use(express.static(dist));
    app.use((req, res, next) => {
      if (req.method !== "GET" && req.method !== "HEAD") return next();
      // API and sample routes stay on the server. Everything else is the React app.
      if (req.path.startsWith("/v1") || req.path === "/health" || req.path.startsWith("/samples")) {
        return next();
      }
      res.sendFile(join(dist, "index.html"));
    });
  }

  const port = Number(process.env.PORT ?? "80");
  app.listen(port, "0.0.0.0", () => {
    console.log(`Kipato listening on ${port}`);
    console.log("SIMULATED issuer is on. The raw statement is never accepted by this server.");
  });
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
