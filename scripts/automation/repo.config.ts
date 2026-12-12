// 自動化スクリプトがリポジトリ固有の値を読む場所。fare-map から写したスクリプトはここだけを見る。
export const REPO_CONFIG = {
  repo: "KitagawaFuuga/meeting-station",
  appName: "meeting-station",
  appSummary: "何人かで会うときに、みんなが行きやすい駅を地図で探すアプリ",
  expectedChecks: ["test", "e2e", "e2e-webkit", "lighthouse"],
} as const;
