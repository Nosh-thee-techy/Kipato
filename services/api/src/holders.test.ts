import { describe, expect, it } from "vitest";
import { createMemoryHolderStore, seededHolderName } from "./holders.js";

describe("holder store", () => {
  it("returns the seeded Wanjiru name for the known demo nonce", () => {
    expect(seededHolderName("e14a5b8e10085e6aca556092ae278977868c1ee19a75a18ea31bf86846566609")).toBe(
      "Wanjiru Njeri",
    );
  });

  it("reads back a name after it is written, without a local JSON file", async () => {
    const store = createMemoryHolderStore();
    const nonce = "ab".repeat(32);
    await store.write(nonce, "Amina Otieno");
    await expect(store.read(nonce)).resolves.toBe("Amina Otieno");
  });

  it("returns null for an unknown nonce", async () => {
    const store = createMemoryHolderStore();
    await expect(store.read("cd".repeat(32))).resolves.toBeNull();
  });
});
