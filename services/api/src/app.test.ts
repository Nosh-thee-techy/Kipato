import { describe, expect, it } from "vitest";
import { parseCriteria } from "./agent.js";

describe("parseCriteria", () => {
  it("turns 3x rent for 3 months into a threshold", () => {
    const parsed = parseCriteria("3x rent of 15000 for 3 months, no gaps");
    expect(parsed.thresholdKes).toBe(45000n);
    expect(parsed.nMonths).toBe(3);
  });
});
