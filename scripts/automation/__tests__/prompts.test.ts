import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";

const dir = ".claude/automation";
const files = readdirSync(dir).filter((f) => f.endsWith(".md"));

describe("自動化のプロンプト", () => {
  it("プロンプトが1件以上ある", () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it("fare-map の名前が残っていない", () => {
    for (const f of files) {
      expect(readFileSync(`${dir}/${f}`, "utf8"), f).not.toContain(
        "fare-map（",
      );
      expect(readFileSync(`${dir}/${f}`, "utf8"), f).not.toMatch(
        /あなたは fare-map/,
      );
    }
  });

  it("このリポジトリに無い docs/DEVELOPMENT.md を読ませない", () => {
    for (const f of files) {
      expect(readFileSync(`${dir}/${f}`, "utf8"), f).not.toContain(
        "DEVELOPMENT.md",
      );
    }
  });

  it("巡回・修正・レビュー・調査の4つのプロンプトがある", () => {
    for (const f of ["patrol.md", "fix.md", "review.md", "research.md"]) {
      expect(files).toContain(f);
    }
  });
});
