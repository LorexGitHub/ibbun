import { randomUUID } from "node:crypto";
import { describe, expect, it } from "vitest";
import { LearnerId } from "@ibbun/shared";
import type { AuthEvent } from "./events.ts";
import type { Learner, Learners, NewLearner } from "./learners.ts";
import { parseOrThrow } from "./parse.ts";
import { DEFAULT_PREFERENCES } from "./preferences.ts";

export type LearnersHarness = {
  learners: Learners;
  add: (learner: NewLearner) => Promise<Learner>;
  events: AuthEvent[];
};

const email = () => `${randomUUID()}@ibbun.test`;
const unknownId = () => parseOrThrow(LearnerId, randomUUID());

export const learnersContract = (make: () => Promise<LearnersHarness>) => {
  describe("identity", () => {
    it("reads a Learner by ID and by email, new accounts as plain Learners", async () => {
      const { learners, add } = await make();
      const address = email();
      const added = await add({ email: address });
      expect(added).toMatchObject({ email: address, role: "learner", deactivated: false });
      expect(await learners.get(added.id)).toEqual(added);
      expect(await learners.findByEmail(address)).toEqual(added);
    });

    it("tells a guest from somebody with an account", async () => {
      const { learners, add } = await make();
      const guest = await add({ email: email(), guest: true });
      const account = await add({ email: email() });
      expect((await learners.get(guest.id))!.guest).toBe(true);
      expect((await learners.get(account.id))!.guest).toBe(false);
    });

    it("finds an email whatever its case", async () => {
      const { learners, add } = await make();
      const added = await add({ email: "Mika.Tanaka@Ibbun.test" });
      expect(added.email).toBe("mika.tanaka@ibbun.test");
      expect((await learners.findByEmail("MIKA.tanaka@ibbun.TEST"))!.id).toBe(added.id);
    });

    it.each([
      ["an empty string", ""],
      ["only spaces", "   "],
      ["no at sign", "mika.ibbun.test"],
      ["spaces around it", " mika@ibbun.test "],
      ["more than 254 characters", `${"a".repeat(250)}@ibbun.test`],
    ])("refuses an email that is %s, when adding and when finding", async (_, bad) => {
      const { learners, add } = await make();
      await expect(add({ email: bad })).rejects.toThrow();
      await expect(learners.findByEmail(bad)).rejects.toThrow();
    });

    it.each([
      ["an unknown role", { email: "a@ibbun.test", role: "admin" }],
      ["an unknown field", { email: "a@ibbun.test", isAdmin: true }],
      ["a non-boolean emailVerified", { email: "a@ibbun.test", emailVerified: "yes" }],
      ["an empty password hash", { email: "a@ibbun.test", passwordHash: "" }],
    ])("refuses a new Learner with %s", async (_, bad) => {
      const { add } = await make();
      await expect(add(bad as never)).rejects.toThrow();
    });

    it("answers null for an unknown Learner", async () => {
      const { learners } = await make();
      expect(await learners.get(unknownId())).toBeNull();
      expect(await learners.findByEmail(email())).toBeNull();
    });
  });

  describe("roles", () => {
    it("makes a Learner a Supervisor and back, and logs each change", async () => {
      const { learners, add, events } = await make();
      const added = await add({ email: email() });
      await learners.setRole(added.id, "supervisor");
      expect((await learners.get(added.id))!.role).toBe("supervisor");
      await learners.setRole(added.id, "learner");
      expect((await learners.get(added.id))!.role).toBe("learner");
      expect(events.filter((e) => e.type === "role-changed")).toEqual([
        { type: "role-changed", learnerId: added.id, role: "supervisor" },
        { type: "role-changed", learnerId: added.id, role: "learner" },
      ]);
    });

    it.each([["admin"], [""], ["Supervisor"], [null], [1]])("refuses the role %j, changes nothing and logs nothing", async (role) => {
      const { learners, add, events } = await make();
      const added = await add({ email: email() });
      await expect(learners.setRole(added.id, role as never)).rejects.toThrow();
      expect((await learners.get(added.id))!.role).toBe("learner");
      expect(events.filter((e) => e.type === "role-changed")).toEqual([]);
    });

    it("refuses to change the role of an unknown Learner", async () => {
      const { learners } = await make();
      await expect(learners.setRole(unknownId(), "supervisor")).rejects.toThrow(/no Learner/);
    });
  });

  describe("deactivation", () => {
    it("deactivates and reactivates a Learner, and logs both", async () => {
      const { learners, add, events } = await make();
      const added = await add({ email: email() });
      await learners.setDeactivated(added.id, true);
      expect((await learners.get(added.id))!.deactivated).toBe(true);
      await learners.setDeactivated(added.id, false);
      expect((await learners.get(added.id))!.deactivated).toBe(false);
      expect(events.filter((e) => e.type === "deactivated" || e.type === "reactivated")).toEqual([
        { type: "deactivated", learnerId: added.id },
        { type: "reactivated", learnerId: added.id },
      ]);
    });
  });

  describe("deactivation input", () => {
    it.each([["true"], [1], [null], [undefined]])("refuses %j as the flag, changes nothing and logs nothing", async (flag) => {
      const { learners, add, events } = await make();
      const added = await add({ email: email() });
      await expect(learners.setDeactivated(added.id, flag as never)).rejects.toThrow();
      expect((await learners.get(added.id))!.deactivated).toBe(false);
      expect(events).toEqual([]);
    });
  });

  describe("preferences", () => {
    it("starts from the defaults", async () => {
      const { learners, add } = await make();
      const added = await add({ email: email() });
      expect(await learners.preferences(added.id)).toEqual(DEFAULT_PREFERENCES);
    });

    it("keeps a change, and later changes build on it", async () => {
      const { learners, add } = await make();
      const added = await add({ email: email() });
      expect(await learners.changePreferences(added.id, { furigana: "off", batchSize: 8 })).toEqual({
        ...DEFAULT_PREFERENCES,
        furigana: "off",
        batchSize: 8,
      });
      await learners.changePreferences(added.id, { explanations: "both", batchTextEvery: 5 });
      expect(await learners.preferences(added.id)).toEqual({
        ...DEFAULT_PREFERENCES,
        furigana: "off",
        batchSize: 8,
        explanations: "both",
        batchTextEvery: 5,
      });
    });

    it("keeps each Learner's preferences apart", async () => {
      const { learners, add } = await make();
      const a = await add({ email: email() });
      const b = await add({ email: email() });
      await learners.changePreferences(a.id, { convertRomaji: false });
      expect((await learners.preferences(a.id)).convertRomaji).toBe(false);
      expect((await learners.preferences(b.id)).convertRomaji).toBe(true);
    });

    it("refuses an invalid change and keeps what was there", async () => {
      const { learners, add } = await make();
      const added = await add({ email: email() });
      await learners.changePreferences(added.id, { newPerDay: 10, reviewsPerDay: 50 });
      expect(await learners.preferences(added.id)).toMatchObject({ newPerDay: 10, reviewsPerDay: 50 });
      await learners.changePreferences(added.id, { newPerDay: null, reviewsPerDay: null });
      expect(await learners.preferences(added.id)).toMatchObject({ newPerDay: null, reviewsPerDay: null });
      await learners.changePreferences(added.id, { batchSize: 9 });
      await expect(learners.changePreferences(added.id, { batchSize: 0 })).rejects.toThrow();
      expect((await learners.preferences(added.id)).batchSize).toBe(9);
    });

    it.each([
      ["an unknown key", { theme: "dark" }],
      ["a known key with an unknown one", { batchSize: 8, theme: "dark" }],
      ["a wrong type", { convertRomaji: "no" }],
      ["a number out of range", { batchSize: 21 }],
      ["a fraction", { batchSize: 2.5 }],
      ["a Batch Text cadence between the two offered", { batchTextEvery: 4 }],
      ["null", null],
      ["an array", []],
      ["a string", "furigana"],
    ])("refuses a change with %s and keeps what was there", async (_, change) => {
      const { learners, add } = await make();
      const added = await add({ email: email() });
      await learners.changePreferences(added.id, { batchSize: 9 });
      await expect(learners.changePreferences(added.id, change)).rejects.toThrow();
      expect(await learners.preferences(added.id)).toEqual({ ...DEFAULT_PREFERENCES, batchSize: 9 });
    });

    it("refuses preferences of an unknown Learner", async () => {
      const { learners } = await make();
      await expect(learners.preferences(unknownId())).rejects.toThrow(/no Learner/);
      await expect(learners.changePreferences(unknownId(), {})).rejects.toThrow(/no Learner/);
    });
  });
};
