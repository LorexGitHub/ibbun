import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  ErrorBody, JlptLevel, LearnerId, LevelBucket, StudyItemId, Timestamp, compareLevels, errorBody,
  idListSchema, isShowcase, parseStrictQuery,
} from "./index.ts";

const uuid = "7b0f5a4e-7f0e-4c1e-9d63-0c2a4f6b8e11";

describe("ids", () => {
  it("accepts a canonical lowercase UUID unchanged", () => {
    expect(LearnerId.safeParse(uuid)).toMatchObject({ success: true, data: uuid });
  });

  it.each([
    ["uppercase", uuid.toUpperCase()],
    ["padded with spaces", ` ${uuid} `],
    ["trailing newline", `${uuid}\n`],
    ["empty", ""],
    ["no hyphens", uuid.replaceAll("-", "")],
    ["not a uuid", "not-a-uuid"],
    ["nil uuid", "00000000-0000-0000-0000-000000000000"],
    ["overlong", `${uuid}${uuid}`],
  ])("rejects %s", (_name, value) => {
    expect(StudyItemId.safeParse(value).success).toBe(false);
  });

  it("rejects a non-string", () => {
    expect(LearnerId.safeParse(123).success).toBe(false);
  });
});

describe("idListSchema", () => {
  const Ids = idListSchema(LearnerId, 2);

  it("accepts one to max ids", () => {
    expect(Ids.safeParse([uuid]).success).toBe(true);
    expect(Ids.safeParse([uuid, uuid]).success).toBe(true);
  });

  it("rejects an empty list", () => {
    expect(Ids.safeParse([]).success).toBe(false);
  });

  it("rejects a list over the bound", () => {
    expect(Ids.safeParse([uuid, uuid, uuid]).success).toBe(false);
  });

  it("rejects a malformed member", () => {
    expect(Ids.safeParse([uuid, "x"]).success).toBe(false);
  });

  it("defaults to a bound of 500", () => {
    const Default = idListSchema(LearnerId);
    expect(Default.safeParse(Array(500).fill(uuid)).success).toBe(true);
    expect(Default.safeParse(Array(501).fill(uuid)).success).toBe(false);
  });
});

describe("JlptLevel", () => {
  it("accepts each of N5 to N1", () => {
    expect(["N5", "N4", "N3", "N2", "N1"].every((l) => JlptLevel.safeParse(l).success)).toBe(true);
  });

  it.each(["n3", "N6", " N3", "N3 ", "", "Unlevelled"])("rejects %j", (value) => {
    expect(JlptLevel.safeParse(value).success).toBe(false);
  });
});

describe("LevelBucket", () => {
  it("accepts N5 to N1 and Unlevelled", () => {
    expect(["N5", "N1", "Unlevelled"].every((l) => LevelBucket.safeParse(l).success)).toBe(true);
  });

  it.each(["unlevelled", "UNLEVELLED", "Unlevelled ", "N0", ""])("rejects %j", (value) => {
    expect(LevelBucket.safeParse(value).success).toBe(false);
  });
});

describe("compareLevels", () => {
  it("orders levels from easiest to hardest", () => {
    expect(compareLevels("N5", "N1")).toBeLessThan(0);
    expect(compareLevels("N1", "N5")).toBeGreaterThan(0);
    expect(compareLevels("N3", "N3")).toBe(0);
  });
});

describe("Timestamp", () => {
  it("accepts ISO timestamps with an offset only", () => {
    expect(Timestamp.safeParse("2026-11-05T10:00:00Z").success).toBe(true);
    expect(Timestamp.safeParse("2026-11-05T10:00:00+09:00").success).toBe(true);
    expect(Timestamp.safeParse("2026-11-05").success).toBe(false);
    expect(Timestamp.safeParse("2026-11-05T10:00:00").success).toBe(false);
  });
});

describe("isShowcase", () => {
  it("reads showcase mode from 1 only", () => {
    expect(["1"].map(isShowcase)).toEqual([true]);
    expect([undefined, "", "0", "true", "yes"].map(isShowcase)).toEqual([false, false, false, false, false]);
  });
});

describe("parseStrictQuery", () => {
  const Query = z.strictObject({ reason: z.enum(["a", "b"]).optional(), limit: z.coerce.number().int().max(50).optional() });

  it("returns the parsed query", () => {
    expect(parseStrictQuery(Query, new URLSearchParams("reason=a&limit=5"))).toEqual({
      success: true,
      data: { reason: "a", limit: 5 },
    });
  });

  it("accepts an empty query", () => {
    expect(parseStrictQuery(Query, new URLSearchParams(""))).toEqual({ success: true, data: {} });
  });

  it("rejects a duplicate key even when both values are valid", () => {
    const result = parseStrictQuery(Query, new URLSearchParams("reason=a&reason=b"));
    expect(result).toEqual({ success: false, message: "Duplicate query key: reason" });
  });

  it("rejects an unknown key", () => {
    expect(parseStrictQuery(Query, new URLSearchParams("other=1")).success).toBe(false);
  });

  it("rejects an invalid value with a message", () => {
    const result = parseStrictQuery(Query, new URLSearchParams("reason=c"));
    expect(result.success).toBe(false);
    expect(result.success === false && result.message.length > 0).toBe(true);
  });
});

describe("error shape", () => {
  it("wraps a message", () => {
    expect(errorBody("bad")).toEqual({ message: "bad" });
  });

  it("accepts only an object with a message", () => {
    expect(ErrorBody.safeParse({ message: "bad" }).success).toBe(true);
    expect(ErrorBody.safeParse({ message: "bad", extra: 1 }).success).toBe(false);
    expect(ErrorBody.safeParse({ message: "" }).success).toBe(false);
  });
});
