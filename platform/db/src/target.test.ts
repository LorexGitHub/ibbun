import { describe, expect, it, vi } from "vitest";
import {
  announceDatabaseTarget,
  claimDatabaseTarget,
  describeDatabaseUrl,
  isLocalHost,
  openDatabaseTarget,
  resolveDatabaseTarget,
  splitOnlineFlag,
} from "./target.ts";

describe("isLocalHost", () => {
  it.each(["localhost", "LOCALHOST", "127.0.0.1", "::1", "[::1]", "host.docker.internal"])("treats %s as local", (host) => {
    expect(isLocalHost(host)).toBe(true);
  });

  it.each(["abc.dsql.eu-north-1.on.aws", "db.rds.amazonaws.com", "10.0.0.5", "example.com"])("treats %s as non-local", (host) => {
    expect(isLocalHost(host)).toBe(false);
  });
});

describe("describeDatabaseUrl", () => {
  it("strips username, password, query string, and hash", () => {
    const shown = describeDatabaseUrl("postgres://supersecret:hunter2@abc.dsql.eu-north-1.on.aws:5432/postgres?sslmode=require&token=xyz#frag");
    expect(shown).toBe("postgres://abc.dsql.eu-north-1.on.aws:5432/postgres");
    expect(shown).not.toContain("supersecret");
    expect(shown).not.toContain("hunter2");
    expect(shown).not.toContain("token");
    expect(shown).not.toContain("xyz");
    expect(shown).not.toContain("frag");
  });

  it("omits port when not present in the URL", () => {
    expect(describeDatabaseUrl("postgresql://admin@abc.dsql.eu-north-1.on.aws/postgres")).toBe("postgresql://abc.dsql.eu-north-1.on.aws/postgres");
  });

  it("does not echo a malformed secret URL in its error", () => {
    expect(() => describeDatabaseUrl("mysql://admin:secretpass@bad.host/db")).toThrow(/invalid database URL/);
    expect(() => describeDatabaseUrl("mysql://admin:secretpass@bad.host/db")).not.toThrow(/secretpass/);
  });
});

describe("splitOnlineFlag", () => {
  it("defaults to local when --online is absent", () => {
    expect(splitOnlineFlag(["seed"])).toEqual({ online: false, rest: ["seed"] });
    expect(splitOnlineFlag([])).toEqual({ online: false, rest: [] });
  });

  it("removes a single --online flag while preserving the remaining arguments", () => {
    expect(splitOnlineFlag(["--online", "grant-supervisor", "a@b.test"])).toEqual({ online: true, rest: ["grant-supervisor", "a@b.test"] });
    expect(splitOnlineFlag(["--level", "N5", "--online"])).toEqual({ online: true, rest: ["--level", "N5"] });
  });

  it("rejects duplicate --online flags", () => {
    expect(() => splitOnlineFlag(["--online", "--online"])).toThrow(/--online.*once/);
  });
});

describe("resolveDatabaseTarget", () => {
  const localUrl = "postgres://ibbun:localpass@localhost:5432/ibbun";
  const onlineUrl = "postgres://admin:secretpass@abc.dsql.eu-north-1.on.aws:5432/postgres?sslmode=require";

  it("accepts a local URL by default and turns IAM off even when DATABASE_IAM_REGION is left over", () => {
    const target = resolveDatabaseTarget(
      { DATABASE_URL: localUrl, DATABASE_IAM_REGION: "eu-north-1", DATABASE_TARGET: "online" },
      { online: false },
    );
    expect(target).toEqual({
      url: localUrl,
      mode: "local",
      display: "postgres://localhost:5432/ibbun",
      iamRegion: "",
    });
  });

  it("refuses a non-local URL without --online and hides credentials", () => {
    expect(() => resolveDatabaseTarget({ DATABASE_URL: onlineUrl }, { online: false })).toThrow(
      /refusing to use non-local DATABASE_URL \(postgres:\/\/abc\.dsql\.eu-north-1\.on\.aws:5432\/postgres\) without --online/,
    );
    expect(() => resolveDatabaseTarget({ DATABASE_URL: onlineUrl }, { online: false })).not.toThrow(/secretpass|admin|sslmode/);
  });

  it("accepts a non-local URL when --online is passed and keeps IAM region", () => {
    const target = resolveDatabaseTarget(
      { DATABASE_URL: onlineUrl, DATABASE_IAM_REGION: "eu-north-1" },
      { online: true },
    );
    expect(target).toEqual({
      url: onlineUrl,
      mode: "online",
      display: "postgres://abc.dsql.eu-north-1.on.aws:5432/postgres",
      iamRegion: "eu-north-1",
    });
  });

  it("leaves iamRegion undefined when --online is used without DATABASE_IAM_REGION", () => {
    const target = resolveDatabaseTarget({ DATABASE_URL: onlineUrl }, { online: true });
    expect(target.iamRegion).toBeUndefined();
  });

  it("refuses a local URL when --online is passed", () => {
    expect(() => resolveDatabaseTarget({ DATABASE_URL: localUrl }, { online: true })).toThrow(
      /--online requires a non-local DATABASE_URL, got postgres:\/\/localhost:5432\/ibbun/,
    );
  });

  it("refuses a query parameter that would point a local-looking URL somewhere else", () => {
    const disguised = "postgres://ibbun:pw@localhost:5432/ibbun?host=abc.dsql.eu-north-1.on.aws";
    expect(() => resolveDatabaseTarget({ DATABASE_URL: disguised }, { online: false })).toThrow(/invalid DATABASE_URL.*host/);
  });

  it("supports custom variable names for publish targets", () => {
    const target = resolveDatabaseTarget(
      { TARGET_DATABASE_URL: onlineUrl, TARGET_DATABASE_IAM_REGION: "eu-north-1" },
      { online: true, urlVar: "TARGET_DATABASE_URL", iamRegionVar: "TARGET_DATABASE_IAM_REGION" },
    );
    expect(target.mode).toBe("online");
    expect(target.iamRegion).toBe("eu-north-1");
    expect(() =>
      resolveDatabaseTarget({ TARGET_DATABASE_URL: onlineUrl }, { online: false, urlVar: "TARGET_DATABASE_URL" }),
    ).toThrow(/TARGET_DATABASE_URL/);
  });

  it("rejects missing or empty URL without leaking anything", () => {
    expect(() => resolveDatabaseTarget({}, { online: false })).toThrow(/DATABASE_URL is not set/);
    expect(() => resolveDatabaseTarget({ DATABASE_URL: "  " }, { online: false })).toThrow(/invalid DATABASE_URL/);
  });
});

describe("announceDatabaseTarget", () => {
  it("writes the mode and sanitized display without secrets", () => {
    const lines: string[] = [];
    announceDatabaseTarget(
      { url: "postgres://admin:secret@abc.dsql.eu-north-1.on.aws:5432/postgres", mode: "online", display: "postgres://abc.dsql.eu-north-1.on.aws:5432/postgres", iamRegion: "eu-north-1" },
      "target",
      (line) => lines.push(line),
    );
    expect(lines).toEqual(["target: online (postgres://abc.dsql.eu-north-1.on.aws:5432/postgres)"]);
    expect(lines[0]).not.toContain("secret");
  });
});

describe("openDatabaseTarget", () => {
  it("announces the target without secrets and creates a pool", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => undefined);
    try {
      const db = openDatabaseTarget(
        { DATABASE_URL: "postgres://ibbun:supersecret@localhost:5432/ibbun", DATABASE_IAM_REGION: "eu-north-1" },
        { online: false, max: 2, label: "migrate" },
      );
      expect(logged).toHaveBeenCalledWith("migrate: local (postgres://localhost:5432/ibbun)");
      expect(logged.mock.calls[0]?.[0]).not.toContain("supersecret");
      expect(db.$client.options.max).toBe(2);
      expect((db.$client.options as { password?: unknown }).password).toBeUndefined();
      await db.$client.end();
    } finally {
      logged.mockRestore();
    }
  });
});

describe("claimDatabaseTarget", () => {
  const quiet = () => undefined;

  it("removes a leftover IAM region so every later pool in the process stays local", () => {
    const env = { DATABASE_URL: "postgres://ibbun:pw@localhost:5432/ibbun", DATABASE_IAM_REGION: "eu-north-1" };
    expect(claimDatabaseTarget(env, { online: false }, quiet).mode).toBe("local");
    expect(env).not.toHaveProperty("DATABASE_IAM_REGION");
  });

  it("keeps the IAM region when the online database is chosen", () => {
    const env = { DATABASE_URL: "postgres://admin@abc.dsql.eu-north-1.on.aws/postgres", DATABASE_IAM_REGION: "eu-north-1" };
    expect(claimDatabaseTarget(env, { online: true }, quiet).mode).toBe("online");
    expect(env.DATABASE_IAM_REGION).toBe("eu-north-1");
  });

  it("refuses a non-local URL without --online and announces nothing", () => {
    const lines: string[] = [];
    const env = { DATABASE_URL: "postgres://admin@abc.dsql.eu-north-1.on.aws/postgres" };
    expect(() => claimDatabaseTarget(env, { online: false }, (line) => lines.push(line))).toThrow(/without --online/);
    expect(lines).toEqual([]);
  });
});
