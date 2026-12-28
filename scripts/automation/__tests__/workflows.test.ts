import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

// YAML ライブラリは devDependencies に無いので、インデントで job の塊を切り出す
const dir = join(process.cwd(), ".github", "workflows");
const read = (name: string): string => readFileSync(join(dir, name), "utf8");

/** コメントだけの行を落とす */
const withoutComments = (text: string): string =>
  text
    .split("\n")
    .filter((line) => !line.trimStart().startsWith("#"))
    .join("\n");

/** 先頭の列にあるキー（`on:` など）の下のブロックを返す */
const topLevelBlock = (text: string, key: string): string => {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => line.startsWith(`${key}:`));
  if (start === -1) return "";
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => /^\S/.test(line));
  return (end === -1 ? rest : rest.slice(0, end)).join("\n");
};

/** `steps:` の下を `      - ` ごとに分ける */
const stepsOf = (text: string): string[] => {
  const afterSteps = text.split(/^ {4}steps:\n/m)[1] ?? "";
  return afterSteps.split(/^(?= {6}- )/m).filter((step) => step.trim() !== "");
};

/** `run:` に書かれたシェルのテキストを集める（1行書きも `|` のブロックも） */
const runBlocks = (text: string): string[] => {
  const lines = text.split("\n");
  const blocks: string[] = [];
  lines.forEach((line, i) => {
    const m = /^(\s*)(?:- )?run:\s*(.*)$/.exec(line);
    if (!m) return;
    const indent = (m[1] ?? "").length;
    const inline = m[2] ?? "";
    if (inline !== "|" && inline !== ">") {
      blocks.push(inline);
      return;
    }
    const body: string[] = [];
    for (const next of lines.slice(i + 1)) {
      if (next.trim() !== "" && next.search(/\S/) <= indent) break;
      body.push(next);
    }
    blocks.push(body.join("\n"));
  });
  return blocks;
};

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
  const workflowFiles = readdirSync(dir).filter((f) => /\.ya?ml$/.test(f));

  // it.each は0件だと何も検査せず通るので、ワークフローが見つかることを別に確かめる
  it("ワークフローが1つ以上見つかる", () => {
    expect(workflowFiles.length).toBeGreaterThan(0);
  });

  it.each(workflowFiles)("%s", (file) => {
    const code = read(file)
      .split("\n")
      .filter((l) => !l.trimStart().startsWith("#"))
      .join("\n");
    expect(code).not.toContain("pull_request_target");
  });
});

describe("tdd-evidence.yml", () => {
  const raw = read("tdd-evidence.yml");
  const code = withoutComments(raw);
  const steps = stepsOf(code);
  const indexOfStep = (needle: string): number =>
    steps.findIndex((step) => step.includes(needle));

  it("on: の下は pull_request だけで、paths と branches の絞り込みが無い", () => {
    const on = topLevelBlock(code, "on");
    const events = on
      .split("\n")
      .map((line) => /^ {2}(\w+):/.exec(line)?.[1])
      .filter((event): event is string => event !== undefined);
    expect(events).toEqual(["pull_request"]);
    expect(code).not.toMatch(/^\s+paths:/m);
    expect(code).not.toMatch(/^\s+branches:/m);
  });

  it("permissions は contents: read だけで、write もシークレットの参照も無い", () => {
    const permissions = topLevelBlock(code, "permissions")
      .split("\n")
      .filter((line) => line.trim() !== "")
      .map((line) => line.trim());
    expect(permissions).toEqual(["contents: read"]);
    expect(code).not.toContain("write");
    expect(code).not.toContain("secrets.");
  });

  it("同じ PR の古い実行を止める concurrency を持つ", () => {
    const concurrency = topLevelBlock(code, "concurrency");
    expect(concurrency).toContain(
      "group: tdd-evidence-${{ github.event.pull_request.number }}",
    );
    expect(concurrency).toContain("cancel-in-progress: true");
  });

  it("job tdd-evidence は auto/ ブランチかつ同じリポジトリの PR だけで動き、別の name を持たない", () => {
    const jobs = topLevelBlock(code, "jobs");
    expect(jobs).toMatch(/^ {2}tdd-evidence:$/m);
    const jobIf = /^ {4}if: (.*)$/m.exec(jobs)?.[1] ?? "";
    expect(jobIf).toBe(
      "startsWith(github.head_ref, 'auto/') && github.event.pull_request.head.repo.full_name == github.repository",
    );
    expect(jobs).not.toMatch(/^ {4}name:/m);
    expect(jobs).toMatch(/^ {4}runs-on: ubuntu-latest$/m);
    expect(jobs).toMatch(/^ {4}timeout-minutes: 45$/m);
  });

  it("checkout は PR の head を全履歴で取り、認証情報を残さない", () => {
    const checkout = steps[indexOfStep("actions/checkout@")] ?? "";
    expect(checkout).toContain(
      "ref: ${{ github.event.pull_request.head.sha }}",
    );
    expect(checkout).toContain("fetch-depth: 0");
    expect(checkout).toContain("persist-credentials: false");
  });

  it("base の版のスクリプト2本（実行側と判定側）を同じフォルダへ写して動かし、PR 側のスクリプトを直接動かさない", () => {
    const shell = runBlocks(code).join("\n");
    expect(shell).toContain(
      'git show "${BASE:?}:scripts/automation/tdd-evidence.ts"',
    );
    expect(shell).toContain(
      'git show "${BASE:?}:scripts/automation/tdd-evidence-judge.ts"',
    );
    expect(shell).toContain('"$RUNNER_TEMP/tdd-evidence-judge.ts"');
    expect(shell).toContain('"$RUNNER_TEMP/tdd-evidence.ts"');
    expect(shell).not.toContain(
      "node --no-warnings scripts/automation/tdd-evidence.ts",
    );
    // node で動かすスクリプトは、引用符の有無にかかわらず、写した版（plan と run の2回）だけ
    const nodeLines = shell
      .split("\n")
      .filter(
        (line) => /^\s*node\b/.test(line) && line.includes("tdd-evidence"),
      );
    expect(nodeLines).toHaveLength(2);
    for (const line of nodeLines) {
      expect(line).toContain('"$RUNNER_TEMP/tdd-evidence.ts"');
    }
    // PR 側のスクリプトのパスは、base の版を取り出す git show の行にしか現れない
    const prSideLines = shell
      .split("\n")
      .filter((line) => line.includes("scripts/automation/tdd-evidence"));
    expect(prSideLines).toHaveLength(2);
    for (const line of prSideLines) {
      expect(line.trimStart()).toMatch(/^git show "\$\{BASE:\?\}:/);
    }
  });

  it("merge-base が求まらないときは、echo の中で握りつぶさず空の BASE を拒む", () => {
    const step = steps[indexOfStep("git merge-base")] ?? "";
    // base の出どころは PR の base.sha（head.sha だと BASE が HEAD になり、PR 側を写して skip で緑になる）
    expect(step).toContain(
      "BASE_SHA: ${{ github.event.pull_request.base.sha }}",
    );
    expect(step).toContain('git merge-base "$BASE_SHA" HEAD');
    expect(step).not.toMatch(/echo[^\n]*\$\(git merge-base/);
    expect(step).toMatch(/^\s*base=\$\(git merge-base /m);
    expect(step).toContain('test -n "$base"');
    expect(step).toContain('echo "BASE=$base" >> "$GITHUB_ENV"');
  });

  it("setup-node の手順が plan の手順より前にある", () => {
    const setupNode = indexOfStep("actions/setup-node@");
    const plan = indexOfStep("id: plan");
    expect(setupNode).toBeGreaterThanOrEqual(0);
    expect(plan).toBeGreaterThanOrEqual(0);
    expect(setupNode).toBeLessThan(plan);
  });

  it("base の版のスクリプトの取り出しと plan は、PR のコードが動く npm ci より前にある", () => {
    const install = indexOfStep("npm ci");
    const copy = indexOfStep('git show "${BASE:?}');
    const plan = indexOfStep("id: plan");
    expect(copy).toBeGreaterThanOrEqual(0);
    expect(plan).toBeGreaterThanOrEqual(0);
    expect(install).toBeGreaterThanOrEqual(0);
    expect(copy).toBeLessThan(install);
    expect(plan).toBeLessThan(install);
  });

  it("npm ci と chromium のインストールは plan の結果で絞り、最後に run を動かす", () => {
    const install = steps[indexOfStep("npm ci")] ?? "";
    expect(install).toContain("if: steps.plan.outputs.skip != 'true'");
    const chromium = steps[indexOfStep("playwright install")] ?? "";
    expect(chromium).toContain(
      "if: steps.plan.outputs.skip != 'true' && steps.plan.outputs.e2e == 'true'",
    );
    expect(chromium).toContain("for i in 1 2 3");
    const run = steps[indexOfStep('tdd-evidence.ts" run "$BASE"')] ?? "";
    expect(run).toContain("if: steps.plan.outputs.skip != 'true'");
    expect(indexOfStep('tdd-evidence.ts" run "$BASE"')).toBe(steps.length - 1);
  });

  it("run: のブロックに ${{ を直接書かない", () => {
    const blocks = runBlocks(code);
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) {
      expect(block).not.toContain("${{");
    }
  });

  it("plan の手順は、node が何も出力しないまま 0 で終わったら失敗する", () => {
    const plan = steps[indexOfStep("id: plan")] ?? "";
    const node = plan.indexOf('tdd-evidence.ts" plan "$BASE"');
    const guard = plan.indexOf(`grep -q '^skip=' "$GITHUB_OUTPUT"`);
    expect(node).toBeGreaterThanOrEqual(0);
    expect(guard).toBeGreaterThan(node);
  });

  it("run の手順は、要約が書かれないまま 0 で終わったら失敗する", () => {
    const run = steps[indexOfStep('tdd-evidence.ts" run "$BASE"')] ?? "";
    const node = run.indexOf('tdd-evidence.ts" run "$BASE"');
    const guard = run.indexOf(`grep -q '赤→緑の確認' "$GITHUB_STEP_SUMMARY"`);
    expect(node).toBeGreaterThanOrEqual(0);
    expect(guard).toBeGreaterThan(node);
  });
});

describe("自動修正の流れ", () => {
  const round = read("auto-fix-round.yml");

  it("CI の修正役は、設定の JSON でフックをすべて止める", () => {
    const settings =
      /cat > "\$RUNNER_TEMP\/settings\.json" <<'JSON'\n([\s\S]*?)\n\s*JSON\n/.exec(
        round,
      )?.[1] ?? "";
    expect(settings).toContain('"disableAllHooks":true');
  });

  it("auto-fix-round.yml に Probity の手順と --tdd-guard の名残が無い", () => {
    for (const word of [
      "probity-summary",
      "PROBITY_LOG",
      "probity --version",
      "--tdd-guard",
      "TDD_GUARD",
      "AUTOMATION_PROBITY_VERIFIED",
    ]) {
      expect(round.includes(word), `${word} が残っている`).toBe(false);
    }
  });

  it("手元の Probity の設定は、修正役に書き換えさせない", () => {
    expect(round).toContain("Edit(probity.config.ts),Write(probity.config.ts)");
  });

  // finalize の job（次の job の手前まで）
  const finalize = (): string => {
    const jobs = topLevelBlock(withoutComments(read("auto-fix.yml")), "jobs");
    return (
      jobs
        .split(/^(?= {2}\w[\w-]*:$)/m)
        .find((job) => /^ {2}finalize:/.test(job)) ?? ""
    );
  };

  it("finalize は tdd-evidence を名前で待ち、待つ間に job が切られない", () => {
    const block = finalize();
    expect(block).toMatch(/^ {4}timeout-minutes: 110$/m);
    expect(block).toContain('select(.name=="tdd-evidence")');
  });

  it("finalize の jq は、tdd-evidence が無ければ空、pending があれば pending、無ければ最後に終わった実行の bucket を返す", () => {
    const block = finalize();
    expect(block).toContain(
      `--jq '[.[] | select(.name=="tdd-evidence")] | if length == 0 then "" elif any(.bucket == "pending") then "pending" else (sort_by(.completedAt) | last | .bucket) end'`,
    );
  });

  it("finalize は、必須チェックを --watch で最大 3000 秒待ち、通ったときだけ tdd-evidence を見る", () => {
    const block = finalize();
    expect(block).toContain(
      'if timeout 3000 gh pr checks "$pr" --required --watch --fail-fast; then',
    );
  });

  it("finalize は pending が1件でもあれば待ち、無ければ最後に終わった実行の結果を見る", () => {
    const block = finalize();
    expect(block).toContain('any(.bucket == "pending")');
    expect(block).toContain("sort_by(.completedAt)");
  });

  it("finalize は tdd-evidence が pass のときだけ成功にし、skipping・fail・cancel は待たずに止める", () => {
    const block = finalize();
    const cases = /case "\$b" in\n([\s\S]*?)\n\s*esac/.exec(block)?.[1] ?? "";
    const arms = cases
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line !== "");
    expect(arms).toEqual([
      "pass) evidence=ok; break ;;",
      "skipping|fail|cancel) break ;;",
    ]);
  });

  it("ready-to-merge と gh pr ready は成功の枝だけにあり、else の枝は to_human する", () => {
    const block = finalize();
    const ifLine = 'if [ "$evidence" = ok ]; then';
    const start = block.indexOf(ifLine);
    expect(start).toBeGreaterThanOrEqual(0);
    const rest = block.slice(start + ifLine.length);
    const elseAt = rest.search(/^\s*else\s*$/m);
    expect(elseAt).toBeGreaterThanOrEqual(0);
    const success = rest.slice(0, elseAt);
    const failure = rest.slice(elseAt).split(/^\s*fi\s*$/m)[0] ?? "";
    expect(success).toContain("--add-label ready-to-merge");
    expect(success).toContain('gh pr ready "$pr"');
    expect(failure).toContain(
      'to_human "赤→緑の確認（tdd-evidence）が通りませんでした（または45分で終わりませんでした）。PR の Checks の要約欄に理由があります。"',
    );
    // 成功の枝の外には、ラベルも draft 解除も無い
    expect(block.split("--add-label ready-to-merge")).toHaveLength(2);
    expect(block.split('gh pr ready "$pr"')).toHaveLength(2);
    expect(failure).not.toContain("ready-to-merge");
    expect(failure).not.toContain("gh pr ready");
  });

  it("最後の（45回目の）試行のあとは sleep しない", () => {
    const block = finalize();
    const loop =
      /for i in \$\(seq 1 45\); do\n([\s\S]*?)\n\s*done/.exec(block)?.[1] ?? "";
    expect(loop).toContain("sleep 60");
    expect(loop).toMatch(
      /\[ "\$i" -lt 45 \] && sleep 60|if \[ "\$i" -lt 45 \]/,
    );
  });

  it("修正役への指示に tdd-evidence と data/・public/ が書かれている", () => {
    const fix = readFileSync(
      join(process.cwd(), ".claude", "automation", "fix.md"),
      "utf8",
    );
    expect(fix).toContain("tdd-evidence");
    expect(fix).toMatch(/^3\. .*`data\/`.*`public\/`/m);
  });
});

describe("デプロイは保存した鍵なしで Azure に入る（OIDC）", () => {
  const deploy = withoutComments(read("deploy.yml"));

  it("どのワークフローも AZURE_CREDENTIALS と azure/login の creds を使わない", () => {
    for (const name of readdirSync(dir)) {
      const text = withoutComments(read(name));
      expect(text, name).not.toContain("AZURE_CREDENTIALS");
      expect(text, name).not.toMatch(/^\s*creds:/m);
    }
  });

  it("deploy.yml は main への push と手動でだけ動く", () => {
    const on = topLevelBlock(deploy, "on");
    expect(on.match(/^ {2}[\w-]+(?=:)/gm)?.map((k) => k.trim())).toEqual([
      "push",
      "workflow_dispatch",
    ]);
    expect(on).toMatch(/^ {4}branches: \[main\]$/m);
  });

  it("azure/login に ID を3つ渡す", () => {
    const login = stepsOf(jobBlock(deploy, "deploy")).filter((s) =>
      s.includes("uses: azure/login@"),
    );
    expect(login).toHaveLength(1);
    expect(login[0]).toContain("client-id: ${{ secrets.AZURE_CLIENT_ID }}");
    expect(login[0]).toContain("tenant-id: ${{ secrets.AZURE_TENANT_ID }}");
    expect(login[0]).toContain(
      "subscription-id: ${{ secrets.AZURE_SUBSCRIPTION_ID }}",
    );
  });

  // Azure 側は「environment が production のジョブ」だけを信用する。外すとログインできない
  it("deploy ジョブは environment production で動き、id-token: write と contents: read だけを持つ", () => {
    const job = jobBlock(deploy, "deploy");
    expect(job).toMatch(/^ {4}environment: production$/m);
    const permissions = /^ {4}permissions:\n((?: {6}.*\n)+)/m.exec(job)?.[1];
    expect(
      permissions
        ?.trim()
        .split("\n")
        .map((l) => l.trim().replace(/\s+#.*$/, ""))
        .sort(),
    ).toEqual(["contents: read", "id-token: write"]);
  });

  // main で動くほかのジョブ（毎晩の自動修正など）が Azure に入れないようにする
  it("id-token と environment の指定は、deploy.yml の deploy ジョブにだけある", () => {
    const elsewhere = readdirSync(dir).map((name) => {
      const text = withoutComments(read(name));
      return {
        name,
        text:
          name === "deploy.yml"
            ? text.replace(jobBlock(text, "deploy"), "")
            : text,
      };
    });
    expect(elsewhere.length).toBeGreaterThan(1);
    for (const { name, text } of elsewhere) {
      expect(text, name).not.toMatch(/id-token["']?\s*:/);
      expect(text, name).not.toContain("write-all");
      expect(text, name).not.toMatch(/(?:^|[{,])\s*["']?environment["']?\s*:/m);
    }
  });
});
