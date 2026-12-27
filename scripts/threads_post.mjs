// 스레드 자동 게시 (Meta Threads API, 2단계: 컨테이너 생성 → publish)
// 기본은 미리보기만. --post + THREADS_USER_ID / THREADS_ACCESS_TOKEN 이 있을 때만 실제 게시.
// 사용: node scripts/threads_post.mjs [--post] [--max 2]
import fs from "node:fs";
import path from "node:path";
import { OUT } from "./lib.mjs";

const POST = process.argv.includes("--post");
const mi = process.argv.indexOf("--max");
const MAX = mi > 0 ? Number(process.argv[mi + 1]) || 2 : Number(process.env.THREADS_MAX || 2);
const UID = process.env.THREADS_USER_ID || "";
const TOKEN = process.env.THREADS_ACCESS_TOKEN || "";
const API = "https://graph.threads.net/v1.0";

const today = JSON.parse(fs.readFileSync(path.join(OUT, "today.json"), "utf8"));
const file = path.join(OUT, "threads", `${today.date}.json`);
if (!fs.existsSync(file)) { console.error("스레드 글 파일이 없어요. 먼저 pick.mjs 를 돌리세요."); process.exit(2); }
const { posts } = JSON.parse(fs.readFileSync(file, "utf8"));
const picks = posts.slice(0, MAX);

for (const [i, text] of picks.entries()) {
  console.log(`\n── 글 ${i + 1} (${text.length}자) ──\n${text}`);
  if (text.length > 500) console.warn(`⚠️ 500자 초과 (${text.length}자) — 잘릴 수 있어요`);
  if (!POST) continue;
  if (!UID || !TOKEN) { console.error("THREADS_USER_ID / THREADS_ACCESS_TOKEN 비밀값이 없어요."); process.exit(1); }
  const c = await fetch(`${API}/${UID}/threads`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ media_type: "TEXT", text, access_token: TOKEN }),
  });
  const cj = await c.json();
  if (!c.ok || !cj.id) { console.error("컨테이너 생성 실패:", JSON.stringify(cj)); process.exit(1); }
  await new Promise((r) => setTimeout(r, 3000)); // Meta 권장: 컨테이너 만든 뒤 잠깐 대기
  const p = await fetch(`${API}/${UID}/threads_publish`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ creation_id: cj.id, access_token: TOKEN }),
  });
  const pj = await p.json();
  if (!p.ok || !pj.id) { console.error("게시 실패:", JSON.stringify(pj)); process.exit(1); }
  console.log(`게시 완료: threads post id ${pj.id}`);
}
if (!POST) console.log("\n(미리보기 모드 — 실제 게시는 --post)");
