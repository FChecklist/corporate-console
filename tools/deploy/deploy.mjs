// node tools/deploy/deploy.mjs [--branch main] [--project corporate-console] [--dry-run]
// The ONE way to deploy the console (0.4.10). Before it calls wrangler it checks dist/:
//   - dist/version.json says env "live" whenever the branch is the production branch (main). 0.4.9 went live as a preview build (6 Dec 2026): the console then asked
//     corporate-*.pages.dev addresses and every Start said "could not open that game". A preview build may still go to any other branch (a preview deployment).
//   - check-dist --deploy: dist/ is fresh, built from the checked-out commit, with today's release stamp.
// Exit 0 = deployed (or, with --dry-run, would deploy); exit 1 = refused, nothing sent to Cloudflare.
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { distProblems } from "./check-dist.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
export const PRODUCTION_BRANCH = "main";

/** why this dist/ may not go to this branch ([] = it may) */
export function envProblems(version, branch) {
  const env = version && version.env;
  if (!env) return ["dist/version.json says no env: rebuild with node build.mjs --env live"];
  if (branch === PRODUCTION_BRANCH && env !== "live") return [`dist/ is a ${env} build, and branch ${branch} is the live console: rebuild with node build.mjs --env live`];
  return [];
}

export function deployProblems(root = ROOT, branch = PRODUCTION_BRANCH, opts = {}) {
  const dist = join(root, "dist"), vf = join(dist, "version.json");
  let v = null;
  try { v = existsSync(vf) ? JSON.parse(readFileSync(vf, "utf8")) : null; } catch { /* reported below */ }
  if (!v) return ["dist/version.json is missing or unreadable: run node build.mjs --env live"];
  return [...envProblems(v, branch), ...(opts.skipDist ? [] : distProblems(root, dist, { deploy: true }))];
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const a = process.argv.slice(2), get = (n, d) => { const i = a.indexOf(n); return i >= 0 ? a[i + 1] : d; };
  const branch = get("--branch", PRODUCTION_BRANCH), project = get("--project", "corporate-console");
  const p = deployProblems(ROOT, branch);
  for (const x of p) console.log(x);
  if (p.length) { console.log("REFUSED: nothing was deployed"); process.exit(1); }
  if (a.includes("--dry-run")) { console.log(`would deploy dist/ to ${project}, branch ${branch}`); process.exit(0); }
  const r = spawnSync("wrangler", ["pages", "deploy", "dist", "--project-name", project, "--branch", branch, "--commit-dirty=true"], { cwd: ROOT, stdio: "inherit", shell: process.platform === "win32" });
  process.exit(r.status ?? 1);
}
