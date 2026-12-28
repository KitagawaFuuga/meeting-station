# Azure に鍵なしで入る設定（OIDC）

デプロイ（`deploy.yml`）は、Azure の鍵を GitHub に保存しない。実行のたびに GitHub が使い捨ての証明書を出し、
Azure がそれを確かめて中に入れる。Azure に「このリポジトリの environment `production` だけを信用する」と1回だけ教えておく。
この形にした理由は [0003](decisions/0003-azure-oidc.md)。

## 前提

- リソースグループとコンテナー アプリができている（[README](../README.md) の「デプロイ」、または [reuse-guide](reuse-guide.md) の3章）
- `az login` と `gh auth login` が済んでいる。Azure でロールを割り当てられる権限（所有者など）がある

## 手順（PowerShell）

上から順に実行する。出てくる値はどれも ID で、鍵ではない。別のリポジトリで使うときは最初の3行を変える。

```powershell
$repo = "KitagawaFuuga/meeting-station"
$rg   = "meeting-station-rg"
$id   = "meeting-station-deploy"

# 1. デプロイ専用の ID を作る（パスワードを持たない）
az identity create --name $id --resource-group $rg --location japaneast
$clientId    = az identity show --name $id --resource-group $rg --query clientId -o tsv
$principalId = az identity show --name $id --resource-group $rg --query principalId -o tsv

# 2. このリソースグループのコンテナー アプリだけを触れるようにする
$rgId = az group show --name $rg --query id -o tsv
az role assignment create --assignee-object-id $principalId --assignee-principal-type ServicePrincipal --role "Container Apps Contributor" --scope $rgId

# 3. environment production のデプロイだけを信用する
$prefix = gh api "repos/$repo/actions/oidc/customization/sub" --jq .sub_claim_prefix
$prefix   # repo:<owner>@<ID>/<repo>@<ID> の形で出れば正常。空なら先へ進まない
az identity federated-credential create --name github-production --identity-name $id --resource-group $rg --issuer "https://token.actions.githubusercontent.com" --subject "${prefix}:environment:production" --audiences "api://AzureADTokenExchange"

# 4. GitHub に environment を作り、main からしか使えないようにする
gh api -X PUT "repos/$repo/environments/production" -F "deployment_branch_policy[protected_branches]=false" -F "deployment_branch_policy[custom_branch_policies]=true"
gh api -X POST "repos/$repo/environments/production/deployment-branch-policies" -f name=main -f type=branch

# 5. ID を3つ登録する（--env を付ける。付けないとリポジトリ全体に入る）
gh secret set AZURE_CLIENT_ID       --repo $repo --env production --body $clientId
gh secret set AZURE_TENANT_ID       --repo $repo --env production --body (az account show --query tenantId -o tsv)
gh secret set AZURE_SUBSCRIPTION_ID --repo $repo --env production --body (az account show --query id -o tsv)
```

## 確かめる

Actions の画面から「Deploy to Azure Container Apps」を手動で動かし、「Login to Azure」と「Update Azure Container App」が通ること。

- ログインで「No matching federated identity record found」: 手順3の subject が違う。エラー文に出る subject と見比べる
- 更新で「AuthorizationFailed」: 手順2の割り当てが届いていない。数分待ってもう一度動かす

## やめる・作り直す

`az identity delete --name meeting-station-deploy --resource-group meeting-station-rg` で、GitHub から Azure に入れなくなる。
取り替えの必要な鍵は無い。
