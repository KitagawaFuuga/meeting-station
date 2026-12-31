import { test, expect } from "@playwright/test";

test("トップの応答に Cross-Origin-Opener-Policy が付く", async ({
  request,
}) => {
  const res = await request.get("/");
  expect(res.headers()["cross-origin-opener-policy"]).toBe("same-origin");
});
