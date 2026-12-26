import { describe, expect, it } from "vitest";
import { REPO_CONFIG } from "../repo.config.ts";

describe("REPO_CONFIG", () => {
  it("repo が owner/name の形をしている", () => {
    expect(REPO_CONFIG.repo).toMatch(/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/);
  });

  it("expectedChecks が空でなく、重複していない", () => {
    expect(REPO_CONFIG.expectedChecks.length).toBeGreaterThan(0);
    expect(new Set(REPO_CONFIG.expectedChecks).size).toBe(
      REPO_CONFIG.expectedChecks.length,
    );
  });
});
