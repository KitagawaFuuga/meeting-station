# 0001: fare-map の自動化を meeting-station に写す

- 日付: 2026-12-12
- 状態: 採用
- 決めた人: 範囲と準備の進め方・デプロイのキャッシュをやめることはユーザー。写す方式・config に集める形・テストの改名・deploy.yml の SHA 固定・Lighthouse の閾値・`hooks/**` の追加は AI

## 背景

fare-map には、Dependabot の PR の確認、問題の巡回と自動修正、画面の写真・ミューテーション・DORA の計測がある（fare-map の `c7b56c5` 時点）。
meeting-station には CI とデプロイしか無く、同じ手間を手でかけていた。

## 選択肢

- 範囲: Dependabot の確認だけ / 巡回と自動修正まで / 画面写真・計測も含めて全部
- 写し方: fare-map のファイルをほぼそのまま写し、リポジトリごとの値だけ1か所に集める / meeting-station 向けに書き直す。
  前者は fare-map 側の修正を差分で追えるが、使わない前提が残る。後者は読みやすいが、追従の手間が増え、写し元の検証も効かなくなる
- 準備: Claude が登録まで行う / ユーザーが手順書を見て行う。後者は値が会話に出ない
- 書き込みのある仕組みの既定: 最初から動かす / 変数で有効にするまで止める

## 決定

- 範囲は全部（ユーザー）。準備はユーザーが手順書（`docs/automation.md`）を見て行い、値は会話に貼らない。既定は止めておき、変数で有効にする（fare-map と同じ。ユーザー）
- アプリで見つかった不具合（ハイドレーション前の入力が失われる、フッターの色のコントラスト）は、先に別の PR（#6）で直し、この自動化の PR はその後に merge する（ユーザー）
- fare-map のファイルを写し、リポジトリごとの値（リポジトリ名・アプリの名前と説明・CI の check 名）は `scripts/automation/repo.config.ts` に集める（AI）
- 路線網（`data/graph.json`）を読むテストは `*.slow.test.ts` に改名する。中身は変えない。ミューテーションテストが除外する名前に合わせるため（AI）
- `deploy.yml` の Actions を SHA で固定する。動作は変わらない。Dependabot の確認がこの形を前提にするため（AI）
- Lighthouse の閾値は fare-map の値のまま。警告だけで落とさない。手元の計測（performance 52、LCP 3.77s、TBT 2287ms、CLS 0.028）では警告が出る（AI）
- `probity.config.ts` に `hooks/**` を足し、TDD のフックと `guard-shell-writes` が同じ範囲を守るようにする。fare-map も同じ（AI）
- デプロイのシークレットはリポジトリ全体に置いたままにする。fare-map と同じ（AI）
- `deploy.yml` の Docker ビルドで Actions のキャッシュ（`type=gha`）を使うのをやめる。毎晩の自動修正は main の範囲で動くので、
  AI が書いたコードが main の範囲のキャッシュを汚し、それが本番のイメージに入りうるため。デプロイのビルドは数分遅くなる。
  選択肢は「この PR でやめる」「残して、自動修正を有効にする前に外すと手順書に書く」で、外し忘れの穴が残らない前者にした（fare-map の決定 0011 と同じ。ユーザー）

## 結果

meeting-station でも、有効化の変数を立てれば Dependabot の確認・巡回・自動修正が動く。立てるまでは書き込みを伴うものは何もしない。
引き受けた欠点は `docs/automation.md` の「meeting-station で残るリスク」に書いた: デプロイのシークレットがリポジトリ全体にあること、
`check-diff` の `stryker.config.` が `stryker.pr.config.mjs` を守れていないこと、
Lighthouse の performance が閾値を下回っていること。
