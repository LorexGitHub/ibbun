import { describe, expect, it } from "vitest";
import { samplesFor, storiesFor } from "./index.ts";

describe("who gets stories", () => {
  it.each([undefined, "0"])("everybody does when SHOWCASE is %j, whatever the switch says", (showcase) => {
    for (const guest of [true, false]) for (const switched of [undefined, "0", "1"]) expect(storiesFor(showcase, switched, guest)).toBe("on");
  });

  it.each([undefined, "", "0", "true"])("nobody does on the showcase while the switch is %j", (switched) => {
    for (const guest of [true, false]) expect(storiesFor("1", switched, guest)).toBe("off");
  });

  it("only somebody with an account does on the showcase once it is switched on", () => {
    expect(storiesFor("1", "1", false)).toBe("on");
    expect(storiesFor("1", "1", true)).toBe("account");
  });
});

describe("who gets the sample stories", () => {
  it("only a guest on the showcase does", () => {
    expect(samplesFor("1", true)).toBe(true);
    expect(samplesFor("1", false)).toBe(false);
    for (const showcase of [undefined, "0"]) for (const guest of [true, false]) expect(samplesFor(showcase, guest)).toBe(false);
  });
});
