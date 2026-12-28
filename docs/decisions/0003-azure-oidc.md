# 0003: Azure へのログインを、保存した鍵から OIDC に変える

- 日付: 2026-12-28
- 状態: 採用
- 決めた人: OIDC に変えることと meeting-station から始めることは所有者（AI が勧め、所有者が選んだ）。細部は AI（下の「AI の判断」）

## 背景

`deploy.yml` は、Azure に入るための長く使える鍵（`AZURE_CREDENTIALS`）を GitHub に保存する前提だった。
リポジトリに書き込める人のワークフローはその鍵を読め、漏れれば取り替えるまで使われる。
Microsoft はこの方式を「Not recommended」と書いている
（[Azure への接続](https://learn.microsoft.com/en-us/azure/developer/github/connect-from-azure)、2026-12-26 確認）。
meeting-station はまだ鍵を登録しておらず、一度もデプロイしていないので、今なら動いているものを壊さずに変えられる。

## 選択肢

- 案A: OIDC。実行のたびに使い捨ての証明書で入る。保存する鍵が無く、取り替えも要らない。Azure 側の設定が最初に1回要る
- 案B: 鍵のまま。fare-map と同じ形で手順も分かっているが、長く使える鍵が残る

## 決定

案A（所有者）。

## 結果

- `AZURE_CREDENTIALS` は使わない。`AZURE_CLIENT_ID`・`AZURE_TENANT_ID`・`AZURE_SUBSCRIPTION_ID`（鍵ではなく ID）を environment `production` に置く
- 最初に [azure-oidc.md](../azure-oidc.md) の手順が要る。merge の前に済ませる。済むまでデプロイは通らない（変える前から通っていない）
- fare-map は鍵のまま。meeting-station で通ることを確かめてから、変えるかを別に決める
- Docker Hub のトークンは残る（鍵なしで入る方法は Team・Business などの組織向けで、個人アカウントでは使えない）
- main に push・merge できる人は、ワークフローを書き換えて Azure に入れる。自動化の App はワークフローを書き換えられないが、アプリのコードを main に入れれば正規のデプロイに乗る。守りは main の ruleset（PR と承認）だが、meeting-station にはまだ無い（`docs/automation.md` の項目4）。自動修正を有効にする前に必ず作る

### AI の判断（所有者が選んでいないもの）

- 信用する相手は「main ブランチ」ではなく「environment `production`」にした。main では毎晩の自動修正（AI が動く）も走るので、
  ブランチで絞ると、将来そのジョブに `id-token: write` が付いたときに Azure へ入れてしまう。
  `id-token: write` と environment が deploy ジョブにしか無いことは `workflows.test.ts` が見る
- Azure 側の ID は、アプリ登録ではなくユーザー割り当てマネージド ID にした。パスワードを持てず、リソースグループを消せば一緒に消える
- ロールは Contributor ではなく、コンテナー アプリだけを扱う Container Apps Contributor にした。これで更新が通るかは、最初のデプロイで確かめる
