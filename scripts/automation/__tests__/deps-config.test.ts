import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EXPECTED_CHECKS } from "../deps-verdict.ts";
import { REPO_CONFIG } from "../repo.config.ts";

// ci.yml の最上位の jobs: 直下のキー（インデント2つ）を拾う
function ciJobNames(): string[] {
  const text = readFileSync(".github/workflows/ci.yml", "utf8");
  const jobs = text.split(/^jobs:\s*$/m)[1] ?? "";
  return [...jobs.matchAll(/^ {2}([A-Za-z0-9_-]+):\s*$/gm)].map((m) => m[1]!);
}

describe("Dependabot の確認の設定", () => {
  it("ci.yml のジョブ名が、見るべき CI（expectedChecks）を全部含む", () => {
    const jobs = ciJobNames();
    for (const name of REPO_CONFIG.expectedChecks) {
      expect(jobs).toContain(name);
    }
  });

  it("EXPECTED_CHECKS が repo.config.ts の expectedChecks と同じ", () => {
    expect([...EXPECTED_CHECKS]).toEqual([...REPO_CONFIG.expectedChecks]);
  });
});
