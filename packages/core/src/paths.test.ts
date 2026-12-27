import { describe, expect, it } from "vitest";
import { repoFile } from "./paths.js";

describe("repoFile", () => {
  it("finds the samples directory from the repo root", () => {
    expect(repoFile("samples")).toMatch(/samples$/);
  });

  it("fails when the requested repo file is missing", () => {
    expect(() => repoFile("samples", "does-not-exist.txt")).toThrow(/Missing samples/);
  });
});
