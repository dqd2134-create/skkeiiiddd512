// go.reviewcut.kr (Cloudflare Pages: reviewcut-go) 재배포
// data/deals.json · functions/_middleware.js · 404.html · og-default.png 를 _cf/go-deploy 로 동기화 후 wrangler 로 배포
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.resolve(root, "..", "_cf", "go-deploy");

const copies = [
  ["data/deals.json", "data/deals.json"],
  ["functions/_middleware.js", "functions/_middleware.js"],
  ["404.html", "404.html"],
  ["og-default.png", "og-default.png"],
];

for (const [src, dst] of copies) {
  const s = path.join(root, src);
  const d = path.join(outDir, dst);
  if (!fs.existsSync(s)) { console.error("missing", s); process.exit(1); }
  fs.mkdirSync(path.dirname(d), { recursive: true });
  fs.copyFileSync(s, d);
}

const deals = JSON.parse(fs.readFileSync(path.join(outDir, "data", "deals.json"), "utf8"));
console.log("go-deploy sync:", Object.keys(deals).length, "deals");

const args = ["--yes", "wrangler@latest", "pages", "deploy", outDir, "--project-name", "reviewcut-go", "--branch", "main", "--commit-dirty=true"];
const r = spawnSync(process.platform === "win32" ? "npx.cmd" : "npx", args, { stdio: "inherit", shell: process.platform === "win32" });
process.exit(r.status ?? 1);
