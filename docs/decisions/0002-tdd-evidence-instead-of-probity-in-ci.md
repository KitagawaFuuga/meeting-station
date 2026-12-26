# 0002: 自動修正の TDD は、CI の中の Probity をやめて、あとから「赤→緑」で確かめる（fare-map の 0015 を写す）

- 日付: 2026-12-21
- 状態: 採用
- 決めた人: 方式は所有者（fare-map の 0015 で AI が4案を並べ、所有者がその案Aを選んだ。下の「選択肢」の案A〜C は meeting-station での写し方の選択肢で別物）。meeting-station に写すことと、写し先を「自動化の PR #7（`feat/automation`）に足す」にしたことも所有者。細部は AI（下の「AI の判断」）

## 背景

fare-map の [0015](https://github.com/KitagawaFuuga/fare-map/blob/main/docs/decisions/0015-tdd-evidence-instead-of-probity-in-ci.md)（PR #93・#94）で、
自動修正の TDD の確かめ方を変えた。変える前の形は、CI の修正役でも手元と同じ Probity のフックを動かすものだった。
その形では、CI で環境変数の消去によりトークンが消え、Probity の判定役が「Not logged in」で全部止まる（fare-map の 2026-12-04、#77）。
修正役の Edit が止まり、`lib/` `app/` `components/` `hooks/` の変更は人に回るしかなかった。

meeting-station の自動化（PR #7、未 merge）は、変える前の形のまま写してあった
（`docs/automation.md` の項目8: アプリ本体の修正はすべて人に回る、`--tdd-guard`、`AUTOMATION_PROBITY_VERIFIED`、Probity の記録）。
merge すれば同じ詰まりを引き継ぐので、有効にする前に新しい形へそろえる。

## 選択肢

- 案A: fare-map の 0015 と同じ形を、PR #7 にコミットを足して写す。CI の修正役はフックを全部止め、PR の CI（`tdd-evidence`）が「変えたテストは直す前で落ち、直した後で通る」を確かめる
- 案B: PR #7 を先に merge し、別の PR で写す。古い形が一度 main に入り、その間に自動修正を有効にすると詰まる
- 案C: 写さず、アプリ本体の修正は人に回し続ける。fare-map と守りが食い違い、写し元の検証も効かなくなる

## 決定

案A（所有者）。方式の理由は fare-map の 0015 のとおり（トークンを AI の近くに置かずに、TDD の証拠を AI の外の決まった手順で機械的に確かめられる）。
PR #7 は未 merge なので、古い形を main に入れずに済み、この PR の中で完結する。
fare-map の 0012（Probity にトークンを渡さない）に当たる記録は meeting-station には無く、`docs/automation.md` の項目8がその扱いだったので、そこを置き換えた。

## 結果

- `auto-fix-round.yml` の修正役は `"disableAllHooks": true` で動く（Probity も `guard-shell-writes` も止まる）。
  `--tdd-guard`、`AUTOMATION_PROBITY_VERIFIED`、Probity の記録（`PROBITY_LOG`、`probity-summary.ts`）は使わなくなった。アプリ本体の修正も draft の PR まで出る
- 手元の開発の Probity は変えない
- 新しいワークフロー `tdd-evidence.yml`（job `tdd-evidence`）が、`auto/` ブランチの PR で、変えたテストを直す前と後で流す。
  シークレットは無く、`contents: read` だけ。base の版のスクリプト2本（`tdd-evidence.ts`・`tdd-evidence-judge.ts`）を、PR のコードが動く前に写して使う
- `auto-fix.yml` の finalize は `tdd-evidence` を名前で最大45分待ち、`pass` のときだけ PR を ready にする。それ以外は人に回る
- main の ruleset の必須チェックにも `tdd-evidence` を足す（手作業。merge のあとの試しのあとに行う。手順は `docs/automation.md`）
- 残るリスクは fare-map の 0015 と同じ（欺く AI は止めない、テストの質は機械では見られない、赤の判定は「どれか1つでも落ちる」）。
  守りはレビュー役の AI、PR のミューテーションテスト、merge に要る所有者の承認

### AI の判断（所有者が選んでいないもの）

- 判定・実行・ワークフロー・`check-diff.ts` の変更とテストは、fare-map の `d7eba26`（#93・#94）と同じ挙動で写した。実装に数えるディレクトリ（`IMPL_DIRS`）も同じ
  （`lib` `app` `components` `hooks` `data` `public`。meeting-station にもすべてある）。設計書・計画書（`docs/superpowers/`）は写さない
- `playwright.config.ts` に `E2E_BASE_URL`（指定されたら webServer を立てず、その URL に向けて流す）を足した。fare-map には既にあり、
  `tdd-evidence.ts` が自分で立てたサーバーに向けて流すのに使う。meeting-station には無く、CI（`CI` が設定される）では webServer が同じポートを取り合って落ちるため。指定しないときの動きは変えない
- `workflows.test.ts` は、meeting-station に既にあった検査（有効化の変数・`auto-fix-round` の呼ばれ方・`pull_request_target`）を残し、fare-map の `tdd-evidence`・自動修正の流れの検査を足した
- `docs/DEVELOPMENT.md` は meeting-station に無いので、その更新は写していない
- `auto-patrol.yml` の `probity --version` の確認（手元のフックが入っていることの確認）は、fare-map も残しているので残した
- 試し（`docs/automation.md`）の「落ちる1・2」は、実装の変更を `lib/` へのコメント追加ではなく `public/` へのファイル追加にした。赤のテスト無しで `lib/` を変えると手元の Probity フックに止められるため。
  落ちる2の単体テストは `lib/__tests__/trial-geo.test.ts`（新規ファイル）で、fare-map の試しの手順に合わせた
