import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// YAML ライブラリは devDependencies に無いので、インデントで job の塊を切り出す
const dir = join(process.cwd(), ".github", "workflows");
const read = (name: string): string => readFileSync(join(dir, name), "utf8");

function jobBlock(text: string, job: string): string {
  const lines = text.split("\n");
  const start = lines.findIndex((l) => l === `  ${job}:`);
  expect(start, `job ${job} が見つかる`).toBeGreaterThanOrEqual(0);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((l) => /^ {2}\S/.test(l) || /^\S/.test(l));
  return rest.slice(0, end === -1 ? undefined : end).join("\n");
}

describe("書き込みのあるワークフローは有効化の変数で止められる", () => {
  const cases = [
    ["auto-patrol.yml", "patrol", "AUTOMATION_PATROL_ENABLED"],
    ["auto-fix.yml", "pick", "AUTOMATION_FIX_ENABLED"],
    ["deps-check.yml", "list", "AUTOMATION_DEPS_ENABLED"],
  ] as const;

  it.each(cases)(
    "%s の %s job の if が vars.%s == 'true' を要る",
    (file, job, variable) => {
      const block = jobBlock(read(file), job);
      expect(block).toMatch(
        new RegExp(`^ {4}if: .*vars\\.${variable} == 'true'`, "m"),
      );
    },
  );
});

describe("auto-fix-round は再利用ワークフローとしてだけ動く", () => {
  it("on が workflow_call だけで、schedule・push・手動では起動しない", () => {
    const text = read("auto-fix-round.yml");
    const on = text.slice(
      text.indexOf("\non:"),
      text.indexOf("\npermissions:"),
    );
    expect(on).toMatch(/^ {2}workflow_call:/m);
    expect(on).not.toMatch(/schedule|push|pull_request|workflow_dispatch/);
  });

  it("auto-fix.yml からだけ呼ばれる", () => {
    const callers = readdirSync(dir)
      .filter((f) => /\.ya?ml$/.test(f))
      .filter((f) => read(f).includes("auto-fix-round.yml"))
      .filter((f) => f !== "auto-fix-round.yml");
    expect(callers).toEqual(["auto-fix.yml"]);
  });
});

describe("どのワークフローも pull_request_target を使わない", () => {
  it.each(readdirSync(dir).filter((f) => /\.ya?ml$/.test(f)))("%s", (file) => {
    const code = read(file)
      .split("\n")
      .filter((l) => !l.trimStart().startsWith("#"))
      .join("\n");
    expect(code).not.toContain("pull_request_target");
  });
});
