import { test, expect } from "@playwright/test";

test("トップが 200 を返す", async ({ request }) => {
  expect((await request.get("/")).status()).toBe(200);
});
