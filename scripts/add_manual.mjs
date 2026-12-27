// 반자동 피드에 상품 1개 추가 → data/manual/<feed>.json (url 에는 제휴 링크를 넣음)
// 사용 1) node scripts/add_manual.mjs oliveyoung "<제휴링크>" "상품명" 21900 --orig 32000 --reviews 1540 --rating 4.8
// 사용 2) 북마클릿 JSON 은 --json 으로, 링크만 --url 로 따로:
//        node scripts/add_manual.mjs ohou --json '{"title":"…","price":23900,"reviews":820}' --url "<제휴링크>"
import path from "node:path";
import { DATA, readJson, writeJson } from "./lib.mjs";

const FEEDS = {
  oliveyoung: { file: "oliveyoung.json", cat: "beauty" },
  ohou: { file: "ohou.json", cat: "home" },
  yeogi: { file: "yeogi.json", cat: "travel" },
  "naver-brand": { file: "naver-brand.json", cat: "brand" },
  "naver-travel": { file: "naver-travel.json", cat: "travel" },
  brandconnect: { file: "brandconnect.json", cat: "brand" },
  toss: { file: "toss.json", cat: "toss" },
};

const argv = process.argv.slice(2);
const feedKey = argv.shift();
const feed = FEEDS[feedKey];
if (!feed) {
  console.error(`피드 이름이 필요해요: ${Object.keys(FEEDS).join(" | ")}`);
  process.exit(2);
}

const flags = {};
const pos = [];
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  if (a.startsWith("--")) { flags[a.slice(2)] = argv[i + 1] ?? ""; i++; } else pos.push(a);
}

let row;
if (flags.json) {
  try { row = JSON.parse(flags.json); } catch { console.error("--json 값이 올바른 JSON 이 아니에요"); process.exit(2); }
  if (flags.url) row.url = flags.url;
} else {
  const [url, title, price] = pos;
  row = { url, title, price: Number(price) || 0 };
}
row.title = String(row.title || "").trim();
row.url = String(row.url || "").trim();
row.price = Number(flags.price ?? row.price) || 0;
row.orig = Number(flags.orig ?? row.orig) || 0;
if (flags.reviews !== undefined) row.reviews = Number(flags.reviews) || 0;
if (flags.rating !== undefined) row.rating = Number(flags.rating) || 0;
if (flags.img !== undefined) row.img = flags.img;
if (flags.note !== undefined) row.note = flags.note;
row.cat = flags.cat || row.cat || feed.cat;
row.addedAt = new Date().toISOString();
if (row.orig && row.orig <= row.price) row.orig = 0;

if (!row.title || !row.url || !row.price) {
  console.error("상품명·가격·제휴링크(url)가 모두 필요해요.");
  process.exit(2);
}

const file = path.join(DATA, "manual", feed.file);
const prev = readJson(file, []);
const list = Array.isArray(prev) ? prev : [];
const dup = list.findIndex((r) => r.url === row.url);
if (dup >= 0) list[dup] = row; else list.push(row);
writeJson(file, list);
console.log(`${feed.file} ← ${row.title} (${row.price.toLocaleString("ko-KR")}원) · 총 ${list.length}개`);
console.log(`리뷰 ${row.reviews || 0}개 ${(Number(row.reviews) || 0) >= 100 ? "→ 컷 통과" : "→ 리뷰 100개 미만이면 랜딩·선별에서 제외돼요"}`);
