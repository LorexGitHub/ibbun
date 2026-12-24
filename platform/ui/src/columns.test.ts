import { describe, expect, it } from "vitest";
import { columnsOf } from "./columns.ts";

describe("columnsOf", () => {
  it.each([
    ["を", ["を"]],
    ["てください", ["てください"]],
    ["ことがある", ["ことがある"]],
    ["たことがある", ["たことが", "ある"]],
    ["ことができます", ["ことがで", "きます"]],
    ["てもいいですか", ["てもいい", "ですか"]],
    ["に限ったことではない", ["に限ったこ", "とではない"]],
    ["といったらありはしない", ["といった", "らありは", "しない"]],
  ])("sets %s in upright columns, right to left", (pattern, columns) => expect(columnsOf(pattern)).toEqual(columns));
});
