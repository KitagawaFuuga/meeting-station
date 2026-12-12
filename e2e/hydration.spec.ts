import { test, expect } from "@playwright/test";
import { stubTiles } from "./helpers";

// 画面はサーバーで描いてから、JS が届いて React が動き出す（ハイドレーション）。回線や端末が
// 遅いと、その間に入力欄へ文字を打てる。入力欄の値を React が持っていると、動き出したときに
// 空の値で上書きされ、打った駅名が消えて候補も出ない（fare-map の WebKit で見つけたものと同じ）

test("画面が動き出す前に駅名を打っても、消えずに候補が出る", async ({
  page,
}) => {
  test.setTimeout(60_000);
  await stubTiles(page);
  // JS の到着を遅らせて、動き出す前に打てる時間を作る
  let delayed = 0;
  await page.route("**/_next/static/chunks/**", async (route) => {
    delayed++;
    await new Promise((r) => setTimeout(r, 2_000));
    await route.continue();
  });
  await page.goto("/", { waitUntil: "commit" });
  const panel = page.locator("aside");
  const input = panel.getByLabel("Aさんの出発駅");
  await input.fill("新宿");

  await expect(
    panel.locator("ul").getByRole("button", { name: /^新宿/ }).first(),
  ).toBeVisible({ timeout: 30_000 });
  await expect(input).toHaveValue("新宿");
  expect(delayed).toBeGreaterThan(0);
});
