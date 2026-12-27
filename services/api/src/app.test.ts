import { describe, expect, it } from "vitest";
import { parseCriteria, parseCriteriaLlm, resolveCriteria } from "./agent.js";
import { createApp } from "./app.js";

describe("parseCriteria", () => {
  it("turns 3x rent for 3 months into a threshold", () => {
    const parsed = parseCriteria("3x rent of 15000 for 3 months, no gaps");
    expect(parsed.thresholdKes).toBe(45000n);
    expect(parsed.nMonths).toBe(3);
  });

  it("reads 45k and three times from messy rent text", () => {
    const parsed = parseCriteria("three times rent, 45k, last quarter, no gaps");
    expect(parsed.rentKes).toBe(45000n);
    expect(parsed.multiple).toBe(3);
    expect(parsed.thresholdKes).toBe(135000n);
    expect(parsed.nMonths).toBe(3);
  });
});

describe("parseCriteriaLlm", () => {
  it("returns null when no API key is set, so the rule-based parser stays in charge", async () => {
    const previous = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    await expect(parseCriteriaLlm("three times rent, 45k, last quarter")).resolves.toBeNull();
    if (previous) process.env.ANTHROPIC_API_KEY = previous;
  });

  it("falls back to rule-based mode when LLM mode is requested without a key", async () => {
    const previous = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    const resolved = await resolveCriteria("3x rent of 15000 for 3 months", "llm");
    expect(resolved.mode).toBe("rule-based");
    expect(resolved.parsed.thresholdKes).toBe(45000n);
    if (previous) process.env.ANTHROPIC_API_KEY = previous;
  });

  it("falls back to the rule-based parser for messy text and does not take a spend cap from the model", async () => {
    const previous = process.env.ANTHROPIC_API_KEY;
    delete process.env.ANTHROPIC_API_KEY;
    const resolved = await resolveCriteria("three times rent, 45k, last quarter, no gaps", "llm");
    expect(resolved.mode).toBe("rule-based");
    expect(resolved.parsed.thresholdKes).toBe(135000n);
    expect(resolved.parsed.nMonths).toBe(3);
    expect(resolved.parsed).not.toHaveProperty("spendCapCents");
    if (previous) process.env.ANTHROPIC_API_KEY = previous;
  });
});

describe("receipt and publish routes", () => {
  it("rejects a nonce that is not 32 bytes", async () => {
    const app = await createApp({ requirePayment: false });
    const server = app.listen(0);
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    try {
      const response = await fetch(`http://127.0.0.1:${port}/v1/receipt/not-a-nonce`);
      expect(response.status).toBe(400);
    } finally {
      server.close();
    }
  });

  it("rejects a publish with no proof", async () => {
    const app = await createApp({ requirePayment: false });
    const server = app.listen(0);
    const address = server.address();
    const port = typeof address === "object" && address ? address.port : 0;
    try {
      const response = await fetch(`http://127.0.0.1:${port}/v1/publish`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      });
      expect(response.status).toBe(400);
    } finally {
      server.close();
    }
  });
});
