import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { parseWebOutputs } from "./input.ts";

const root = resolve(import.meta.dirname, "../..");
const env = { ...process.env, SHOWCASE: "1" };
const run = (command, args, cwd = root) => {
  const result = spawnSync(command, args, { cwd, env, stdio: ["ignore", "pipe", "inherit"], encoding: "utf8", shell: process.platform === "win32" });
  if (result.status !== 0) throw new Error(`${command} ${args.join(" ")} failed`);
  return result.stdout.trim();
};

run("node", ["scripts/infra/build.mjs"]);
const outputs = parseWebOutputs(run("terraform", ["output", "-json"], resolve(root, "infra/showcase")));
const bucket = `s3://${outputs.bucket}`;
const dist = resolve(root, "apps/web/dist");
run("aws", ["s3", "sync", resolve(dist, "assets"), `${bucket}/assets`, "--delete", "--cache-control", "public,max-age=31536000,immutable", "--only-show-errors"]);
run("aws", ["s3", "sync", dist, bucket, "--delete", "--exclude", "assets/*", "--exclude", "index.html", "--exclude", "licences.txt", "--cache-control", "no-cache", "--only-show-errors"]);
// why: without a charset the browser misreads the copyright signs and names.
run("aws", ["s3", "cp", resolve(dist, "licences.txt"), `${bucket}/licences.txt`, "--content-type", "text/plain; charset=utf-8", "--cache-control", "no-cache", "--only-show-errors"]);
// why: uploaded last, so the page never names an asset that is not uploaded yet.
run("aws", ["s3", "cp", resolve(dist, "index.html"), `${bucket}/index.html`, "--cache-control", "no-cache", "--only-show-errors"]);
run("aws", ["cloudfront", "create-invalidation", "--distribution-id", outputs.distributionId, "--paths", "/index.html"]);
console.log(`deployed to ${outputs.url}`);
