import { createRequire } from "node:module";
import { expect, it } from "vitest";

it("resolves the selector used by react-native-svg with its compatible DOM adapter", () => {
  const mobile = createRequire(new URL("../../mobile/package.json", import.meta.url));
  const svg = createRequire(mobile.resolve("react-native-svg/package.json"));
  const path = { type: "tag", name: "path", attribs: { class: "brand" }, children: [], parent: null };
  const select = svg("css-select").default as (selector: string, nodes: (typeof path)[]) => (typeof path)[];
  expect(select("path.brand", [path])).toEqual([path]);
  expect(select("path.other", [path])).toEqual([]);
});
