import { expect, it } from "vitest";
import { boundsOf } from "@/lib/geo";

it("点が1つも無いとき、範囲は null になる", () => {
  expect(boundsOf([])).toBeNull();
});
