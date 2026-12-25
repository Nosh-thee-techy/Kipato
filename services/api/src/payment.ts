import type { Express } from "express";
import { paymentMiddleware, x402ResourceServer } from "@x402/express";
import { HTTPFacilitatorClient } from "@x402/core/server";
import { ExactStellarScheme } from "@x402/stellar/exact/server";
import { env } from "./env.js";

export function paymentConfigured(): boolean {
  return Boolean(env.facilitator && env.payeePublic);
}

export function mountPayment(app: Express): void {
  if (!paymentConfigured()) {
    throw new Error("x402 needs FACILITATOR_URL and PAYEE_PUBLIC.");
  }
  const facilitator = new HTTPFacilitatorClient({ url: env.facilitator });
  const network = (env.network.includes(":") ? env.network : "stellar:testnet") as `${string}:${string}`;
  const resourceServer = new x402ResourceServer(facilitator).register(network, new ExactStellarScheme());
  app.use(
    paymentMiddleware(
      {
        "POST /v1/check": {
          accepts: [{ scheme: "exact", price: `$${env.priceUsd}`, network, payTo: env.payeePublic }],
          description: "Kipato: verify an income threshold proof on Stellar",
          mimeType: "application/json",
        },
      },
      resourceServer,
    ),
  );
}
