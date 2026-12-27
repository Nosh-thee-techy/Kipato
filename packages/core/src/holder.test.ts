import { describe, expect, it } from "vitest";
import { cleanHolderName, displayHolderName } from "./holder.js";

describe("cleanHolderName", () => {
  it("keeps a normal worker name and collapses extra spaces", () => {
    expect(cleanHolderName("  Wanjiru   Njeri ")).toBe("Wanjiru Njeri");
  });

  it("rejects an empty name, a long name, and markup", () => {
    expect(cleanHolderName("")).toBeNull();
    expect(cleanHolderName("A".repeat(61))).toBeNull();
    expect(cleanHolderName("<script>alert(1)</script>")).toBeNull();
  });
});

describe("displayHolderName", () => {
  it("uses the server name and ignores a spoofed query name", () => {
    expect(displayHolderName("Wanjiru Njeri", "Someone Else")).toBe("Wanjiru Njeri");
  });

  it("does not accept a query name when the server has none", () => {
    expect(displayHolderName(null, "Someone Else")).toBeNull();
  });
});
