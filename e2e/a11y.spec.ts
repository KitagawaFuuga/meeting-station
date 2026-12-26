import { test, expect, type Page, type TestInfo } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { stubTiles } from "./helpers";

// アクセシビリティの自動検査（axe）。重さが serious・critical の違反があれば落とす。
// moderate・minor は落とさず、結果に添付して見えるようにする（落とす基準は小さく始めて、
// 直せたら上げる。fare-map の docs/decisions/0006 と同じ考え方）。
// 自動検査で見つかるのは WCAG の一部だけ。キーボード操作や読み上げの確認の代わりにはならない。

// best-practice（見出しの順番など、WCAG の外の推奨）も含める。止めるかは WCAG と同じく重さで決める
const WCAG_TAGS = [
  "wcag2a",
  "wcag2aa",
  "wcag21a",
  "wcag21aa",
  "wcag22aa",
  "best-practice",
];
const BLOCKING = new Set(["serious", "critical"]);

async function checkA11y(page: Page, testInfo: TestInfo, label: string) {
  const results = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

  await testInfo.attach(`axe-${label}.json`, {
    body: JSON.stringify(results.violations, null, 2),
    contentType: "application/json",
  });

  const summary = (v: (typeof results.violations)[number]) =>
    `${v.impact} ${v.id}: ${v.help} (${v.nodes.length}箇所: ${v.nodes
      .slice(0, 3)
      .map((n) => n.target.join(" "))
      .join(" / ")})`;

  for (const v of results.violations.filter(
    (v) => !BLOCKING.has(v.impact ?? ""),
  ))
    testInfo.annotations.push({ type: "a11y", description: summary(v) });

  const blocking = results.violations
    .filter((v) => BLOCKING.has(v.impact ?? ""))
    .map(summary);
  expect(blocking, `${label} の serious・critical の違反`).toEqual([]);
}

test("開いた直後の画面に、重いアクセシビリティの違反が無い", async ({
  page,
}, testInfo) => {
  await stubTiles(page);
  await page.goto("/");
  await expect(page.locator("canvas.maplibregl-canvas")).toBeVisible({
    timeout: 30_000,
  });
  await checkA11y(page, testInfo, "initial");
});

test("検索結果を出した画面に、重いアクセシビリティの違反が無い", async ({
  page,
}, testInfo) => {
  test.skip(
    testInfo.project.name !== "chromium",
    "検索の手順はデスクトップのサイドバーで組んでいる",
  );
  await stubTiles(page);
  await page.goto("/");

  const panel = page.locator("aside");
  for (const [label, name] of [
    ["Aさんの出発駅", "大宮"],
    ["Bさんの出発駅", "立川"],
    ["目的駅", "横浜"],
  ] as const) {
    await panel.getByLabel(label).fill(name);
    const suggestion = panel
      .locator("ul")
      .getByRole("button", { name: new RegExp(`^${name}`) })
      .first();
    await expect(suggestion).toBeVisible({ timeout: 15_000 });
    await suggestion.click();
  }
  await panel.getByRole("button", { name: "検索" }).click();
  await expect(
    panel.getByRole("table").locator("tbody tr").last(),
  ).toContainText("現地集合（横浜）", { timeout: 30_000 });

  await checkA11y(page, testInfo, "results");
});
