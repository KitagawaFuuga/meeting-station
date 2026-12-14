# fare-map の自動化を meeting-station に移す Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** fare-map（`KitagawaFuuga/fare-map` の `c7b56c5`）の自動化（Dependabot の確認・巡回と自動修正・画面写真・ミューテーション・DORA）を meeting-station で動く形にする。書き込みのある仕組みは既定で止めておく。

**Architecture:** fare-map のファイルをほぼそのまま写す。リポジトリごとに違う値（リポジトリ名・アプリの名前と説明・CI の check 名）だけを新しい `scripts/automation/repo.config.ts` に集め、写したファイルはそこから読む。あとで fare-map 側を直したときに差分を写しやすくするため、それ以外は変えない。

**Tech Stack:** GitHub Actions、Node 24（`node --no-warnings x.ts` で直接実行）、Vitest、Playwright、Stryker、Lighthouse CI、anthropics/claude-code-action。

**Spec:** 会話でユーザーが決めたこと（2026-12-12）。設計書は無いので、この節を spec とする:
- 対象は meeting-station。範囲は「Dependabot の確認」「巡回と自動修正」「画面写真・計測（ミューテーション・DORA）」の全部
- 進め方は fare-map のファイルを写して合わせる
- 準備（GitHub App を入れる、シークレット3つ、merge に承認1件）はユーザーが手順書を見て行う。値は会話に貼らない
- 既定は止めておき、変数で有効にする（fare-map と同じ）

## Global Constraints

- 写し元は fare-map の `c7b56c5`。手元の写し元は `C:\Users\fuuga\source\repos\fare-map-automation`（detached。`git log -1` が c7b56c5 であることを確かめてから写す）
- 写したファイルへの変更は、`repo.config.ts` を読むようにする変更と、各タスクに書いた変更だけ。好みでの書き換えはしない
- シークレット名・変数名は fare-map と同じ: `AUTOMATION_APP_CLIENT_ID`・`AUTOMATION_APP_PRIVATE_KEY`・`CLAUDE_CODE_OAUTH_TOKEN`、`AUTOMATION_APP_SLUG`・`AUTOMATION_MODEL`・`AUTOMATION_PATROL_ENABLED`・`AUTOMATION_FIX_ENABLED`・`AUTOMATION_DEPS_ENABLED`・`AUTOMATION_PROBITY_VERIFIED`
- 書き込みのあるワークフロー（auto-patrol・auto-fix・deps-check）は、有効化の変数が `'true'` でないと何もしない（fare-map の形のまま）。書き込みの無いもの・ラベルを外すだけのもの（CI のジョブ・deps-unlabel・mutation・mutation-pr・auto-screens・dora）は fare-map と同じく最初から動く
- `pull_request_target` は使わない（公開リポジトリでは GitHub が既定で止める。fare-map の決定 0014）
- `lib/` `app/` `components/` `hooks/` の中身は変えない。例外は Task 1 Step 1 の、路線網を読むテストの改名だけ（中身は1文字も変えない。改名の判断はタスクの「Ruling」に書く）
- テストは `scripts/automation/__tests__/`・`scripts/analysis/__tests__/` に置く（Task 5 の slow-test-naming は写し元と同じ `lib/__tests__/`。テストの新規追加なので Probity は止めない）
- 写したテストの期待は弱めない。リポジトリ名を表す期待は `REPO_CONFIG` に置き換えてよい。テスト用の固定値（`SLUG="fare-map-bot"` など、リポジトリを表さないもの）はそのままでよい
- 新しい devDependencies は fare-map の `package-lock.json` と同じ版
- 文書・コメントは日本語。値やキーを文書に書かない
- 写したコメント・プロンプトが指す fare-map の文書（`docs/decisions/0002`〜`0014`、`docs/superpowers/specs/…`、`docs/ai-incidents.md` の fare-map の日付の行）は meeting-station に無い。`fare-map の docs/decisions/0006` のように、fare-map のものだと分かる書き方に直す（中身は写さない）

## Review Focus

1. `repo.config.ts` の `repo` 以外に `KitagawaFuuga/fare-map` が残る → `--repo` や URL の検査が fare-map を向く。Task 6 で grep して、残りが「写し元」の説明・出典・テスト用の固定値だけであることを確かめる
2. CI の check 名と `expectedChecks` の食い違い → Dependabot の確認がずっと「未完了」で人に回る。Task 3 Step 1 のテスト
3. Lighthouse の閾値が meeting-station で最初から落ちる → CI が赤になる。Task 2 Step 2 で実測
4. Stryker の計測中に路線網を読むテストが混ざる → setup が落ちる。Task 5 Step 2 で全体の dry run
5. 書き込みのあるジョブに有効化の条件が付いていない → 準備の前に Issue・PR・ラベルが書かれる。Task 6 Step 1 の配線テスト

---

### Task 1: 土台（改名・共通スクリプト・設定・フック）

**Files:**
- Rename: 路線網（`data/graph.json`、`getGraphStore`）を読む `lib/**/__tests__/*.test.ts` を `*.slow.test.ts` に（候補: `lib/fare/__tests__/{calculator,fare-sources,real-fares,verify-candidate}`、`lib/graph/__tests__/{data-integrity,operator-alias}`、`lib/server/__tests__/{meeting-path-route,meeting-route}`。読んでいないものは改名しない。`lib/__tests__/no-control-chars` はリポジトリ全体を読むので、fare-map と同じく改名する）
- Create: `scripts/automation/repo.config.ts`、`scripts/automation/__tests__/repo-config.test.ts`
- Create（写す）: `scripts/automation/` の `secret-scan.ts` `usage-summary.ts` `webfetch-guard.ts` `build-context.ts` `check-diff.ts` `find-pr.ts` `pick-issue.ts` `review-verdict.ts` `file-findings.ts` `patrol-topic.ts` `probity-summary.ts` `ai-pr-stats.ts` `labels.json` `setup-labels.ts` と各テスト（`labels.test.ts` だけは Task 4 で写す。`.claude/automation/` の6ファイルとの一致を見るため）
- Create（写す）: `scripts/hooks/guard-shell-writes.ts` と `scripts/hooks/__tests__/`、`.github/ISSUE_TEMPLATE/finding.md`、`.github/pull_request_template.md`
- Modify: `.claude/settings.json`（fare-map の Probity の `PROBITY_LOG`・`--debug` と guard-shell-writes のフックを足す。meeting-station の既存の設定は消さない）、`tsconfig.json`（`allowImportingTsExtensions: true` と exclude）、`vitest.config.ts`（`.stryker-tmp/**` の除外）、`.gitignore`・`.prettierignore`・`eslint.config.mjs` の除外（`reports/`・`.stryker-tmp/`・`.lighthouseci/`・`.automation-out/`。fare-map と同じ行）、`.github/dependabot.yml`（`cooldown: default-days: 14` を両方の ecosystem に。コメントも写す）

**Interfaces:**
- Produces: `export const REPO_CONFIG = { repo: "KitagawaFuuga/meeting-station", appName: "meeting-station", appSummary: string, expectedChecks: ["test", "e2e", "e2e-webkit", "lighthouse"] } as const`。`appSummary` は README の冒頭から1文（何人かで会うときに、みんなが行きやすい駅を地図で探すアプリ、相当）

- [ ] Step 1: 写し元が c7b56c5 か確かめる。改名を `git mv` で行う（フックを入れる前なので、guard-shell-writes には止められない。中身は変えない）。`npm test` で改名前後のテスト数が同じことを確かめる
- [ ] Step 2: `repo-config.test.ts`: `REPO_CONFIG.repo` が `/^[A-Za-z0-9-]+\/[A-Za-z0-9._-]+$/` に合う、`expectedChecks` が空でなく重複しない → FAIL を見る → `repo.config.ts` を書いて PASS
- [ ] Step 3: 上のファイルを写す。`check-diff.ts` の守る一覧は1つも外さない（meeting-station にまだ無いファイルも守る）
- [ ] Step 4: `npx vitest run C:/Users/fuuga/source/repos/meeting-station/scripts/` → PASS。`npm run typecheck`・`lint`・`format:check` → 0
- [ ] Step 5: コミット（改名と、写したものを分ける）`test: 路線網を読むテストを *.slow.test.ts にする`、`feat(automation): fare-map の共通スクリプトとフックを写す`

### Task 2: CI に WebKit・Lighthouse・a11y を足し、Actions を commit で固定する

**Files:**
- Modify: `.github/workflows/ci.yml`（fare-map の `e2e-webkit`・`lighthouse` のジョブを写す）、`.github/workflows/deploy.yml`（`uses:` を写し元と同じ書き方の commit SHA ＋版のコメントに。動きは変えない）、`playwright.config.ts`（webkit・mobile-safari の project を fare-map と同じ条件で）、`package.json`（`lighthouse` スクリプト、`@lhci/cli`・`@axe-core/playwright`）
- Create（写す）: `lighthouserc.json`、`scripts/analysis/lighthouse-summary.ts` と テスト、`e2e/a11y.spec.ts`（画面の場所は meeting-station に合わせる）

- [ ] Step 1: lighthouse-summary のテストを写し、FAIL を見る → 写して PASS
- [ ] Step 2: `npm run build` のあと `npm run lighthouse`。fare-map の閾値で落ちる項目は実測値に合わせ、`lighthouserc.json` と `lighthouse-summary.ts` の `LIMIT` を同じ値にする（テストが一致を見る）。変えた値と理由はメモして Task 6 の決定に書く
- [ ] Step 3: `E2E_WEBKIT=1 npx playwright test --project webkit --project mobile-safari` と a11y の spec → 通る。アプリ側の不具合で落ちたら直さずに止めて報告
- [ ] Step 4: コミット `ci: WebKit・Lighthouse・a11y のジョブを足し、Actions を commit で固定する`

### Task 3: Dependabot の確認

**Files:**
- Create（写す）: `scripts/automation/deps-*.ts`（lockfile・registry・tarball・advisories・actions・verdict・prose・check）と各テスト、`npm-registry-keys.json`、`.claude/automation/deps-summary.md` `deps-review.md`、`.github/workflows/deps-check.yml` `deps-unlabel.yml` `auto-screens.yml`、`scripts/automation/screens.config.ts` `screens.spec.ts`
- Modify（写したもの）: `deps-check.ts` の `REPO`、`deps-verdict.ts` の `EXPECTED_CHECKS`・画面写真の URL の正規表現・「挙動を見る CI（…）」の文を `REPO_CONFIG` から作る。プロンプトの「fare-map」は手で `meeting-station` に書き換える（プロンプトの置き換え記号に名前は無い）

- [ ] Step 1: `__tests__/deps-config.test.ts`: `.github/workflows/ci.yml` のジョブ名の集合が `REPO_CONFIG.expectedChecks` を全部含む、`EXPECTED_CHECKS` が `REPO_CONFIG.expectedChecks` と同じ → FAIL を見る
- [ ] Step 2: 写して置き換える → 写したテストと Step 1 が PASS
- [ ] Step 3: `secret-scan` のフックが `npm-registry-keys.json` を止めたら、ユーザーに手でコミットしてもらう（フックは変えない）
- [ ] Step 4: `screens.config.ts` の撮る画面は meeting-station の画面に合わせる
- [ ] Step 5: コミット `feat(automation): Dependabot の PR を毎晩確かめる仕組みを写す`

### Task 4: 巡回と自動修正

**Files:**
- Create（写す）: `.github/workflows/auto-patrol.yml` `auto-fix.yml` `auto-fix-round.yml`、`.claude/automation/patrol.md` `fix.md` `review.md` `research.md`、`scripts/automation/__tests__/labels.test.ts`
- Modify（写したもの）: プロンプトの「fare-map（日本の鉄道の運賃を地図で調べる…）」を meeting-station の名前と説明に。運賃の観点は meeting-station も運賃を出すので残す。`patrol.md` の docs の観点が読む `docs/DEVELOPMENT.md` は meeting-station に無いので、`README.md`・`docs/` 配下に置き換える

- [ ] Step 1: `__tests__/prompts.test.ts`: `.claude/automation/*.md` に `fare-map` が含まれない → FAIL を見る → 写して直して PASS。`labels.test.ts` も PASS
- [ ] Step 2: 写し元との差分が名前・説明・`docs/DEVELOPMENT.md` の置き換え・fare-map の文書への参照の書き方だけであることを `git diff --no-index` で確かめる
- [ ] Step 3: コミット `feat(automation): 巡回と自動修正のワークフローを写す`

### Task 5: ミューテーションと DORA

**Files:**
- Create（写す）: `stryker.config.mjs` `stryker.pr.config.mjs` `vitest.stryker.config.ts` `vitest.stryker.setup.ts`、`.github/workflows/mutation.yml` `mutation-pr.yml` `dora.yml`、`scripts/analysis/mutation-summary.ts` `dora-metrics.ts` と各テスト、`lib/__tests__/slow-test-naming.test.ts`
- Modify: `package.json`（`test:mutation`、`@stryker-mutator/core`・`@stryker-mutator/vitest-runner`）

- [ ] Step 1: slow-test-naming を写す → Task 1 の改名で PASS（FAIL なら改名漏れ。Task 1 に戻る）
- [ ] Step 2: `npx stryker run --dryRunOnly`（全体）→ setup が路線網の読み込みで落ちない
- [ ] Step 3: コミット `feat(automation): ミューテーションテストと DORA の集計を写す`

### Task 6: 手順書・記録・配線の確認

**Files:**
- Create: `docs/automation.md`（fare-map のものを写して直す。冒頭に「ユーザーがやる準備」: App を meeting-station にも入れる（workflows 権限は付けない）、シークレット3つを `gh secret set <名前> -R KitagawaFuuga/meeting-station` で登録（値は貼らない）、変数 `AUTOMATION_APP_SLUG` など、ruleset で merge に承認1件、`node --no-warnings scripts/automation/setup-labels.ts` でラベル、有効化の順番。残るリスクに「デプロイのシークレットはリポジトリ全体に置いてある（fare-map と同じ）」「check-diff の `stryker.config.` は `stryker.pr.config.mjs` を守れていない（写し元の穴）」を書く）
- Create: `docs/decisions/README.md`、`docs/decisions/0001-automation-from-fare-map.md`（決めた人: 範囲と準備の進め方はユーザー、写す方式・config に集める形・改名・Lighthouse の閾値は AI）、`docs/ai-incidents.md`（fare-map と同じ見出し）
- Create: `scripts/automation/__tests__/workflows.test.ts`: auto-patrol・auto-fix・deps-check の各 job の `if` に対応する `vars.AUTOMATION_*_ENABLED == 'true'` がある。auto-fix-round は `workflow_call` だけで起動し、auto-fix からだけ呼ばれる。どのワークフローにも `pull_request_target` が無い
- Modify: `CLAUDE.md`（fare-map の「記録」の節と WebKit の E2E の行を足す）

- [ ] Step 1: workflows.test.ts → PASS。enable の条件を1つ消して FAIL を見てから戻す（バックアップから戻す）
- [ ] Step 2: 全体で `fare-map` を grep し、残りが写し元の説明・出典・テスト用の固定値だけであることを確かめる。`docs/decisions/0`・`docs/superpowers/specs`・`DEVELOPMENT.md` も grep し、meeting-station に無い文書を指すものが残っていないことを確かめる
- [ ] Step 3: `npm test` を2回、`typecheck`・`lint`・`format:check`・`npm run e2e`
- [ ] Step 4: コミット `docs(automation): 準備の手順書と決定 0001 を書く`
