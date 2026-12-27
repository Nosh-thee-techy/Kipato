import { describe, expect, it } from "vitest";
import { testnetExplorerTxUrl } from "./explorer.js";

describe("testnetExplorerTxUrl", () => {
  it("opens the hash on Soroban Scan testnet", () => {
    expect(testnetExplorerTxUrl("b4945de67818280549e62439039d21a3e6c6fc30a18d858d15f50b7afbcdb678")).toBe(
      "https://testnet.sorobanscan.com/transactions/b4945de67818280549e62439039d21a3e6c6fc30a18d858d15f50b7afbcdb678",
    );
  });
});
