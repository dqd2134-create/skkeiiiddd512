// 스레드 수동 게시용 "대본 + 카드 이미지" 한 번에 뽑기
// 사용법:
//   node scripts/draft.mjs                 → 오늘의 픽 목록(번호) 보여주기
//   node scripts/draft.mjs 2               → 오늘의 픽 2번 상품
//   node scripts/draft.mjs --slug=212ott6  → 슬러그로 지정
//   node scripts/draft.mjs --q=세럼        → 제목 검색(무거운 순 1개)
//   옵션: --ratio=1:1 (기본 4:5=1080x1350)
// 결과물: out/drafts/<slug>/threads.md · card.html · card.png · meta.json
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { DATA, OUT, ROOT, SITE_URL, GO_BASE, readJson, writeJson, fmt, cutOf, disclosureFor } from "./lib.mjs";
import { withChrome } from "./browser.mjs";

const argv = process.argv.slice(2);
const flags = Object.fromEntries(argv.filter((a) => a.startsWith("--")).map((a) => { const [k, ...v] = a.slice(2).split("="); return [k, v.join("=")]; }));
const positional = argv.find((a) => !a.startsWith("--"));

const items = readJson(path.join(DATA, "items.json"), { items: [] }).items || [];
const deals = readJson(path.join(DATA, "deals.json"), {});
const today = readJson(path.join(OUT, "today.json"), { deals: [] });
const todayDeals = today.deals || [];

function printToday() {
  console.log("오늘의 픽 (번호로 고르세요: node scripts/draft.mjs 1)");
  if (!todayDeals.length) console.log("  (오늘의 픽이 없어요 — node scripts/pick.mjs 먼저)");
  todayDeals.forEach((d, i) => console.log(`  ${i + 1}. [${d.cut}컷] ${d.title.slice(0, 40)} · ${fmt(d.price)}원${d.disc ? ` -${d.disc}%` : ""} · 리뷰 ${fmt(d.reviews)} · ${d.slug}`));
  const rest = items.filter((it) => (it.reviews || 0) >= 100 && it.url && !todayDeals.some((d) => d.id === it.id))
    .sort((a, b) => (b.disc || 0) - (a.disc || 0) || b.reviews - a.reviews).slice(0, 10);
  if (rest.length) {
    console.log("\n그 외 후보 (--id= 또는 --q= 로 지정)");
    for (const it of rest) console.log(`  · [${it.cut}컷] ${it.title.slice(0, 44)} · ${fmt(it.price)}원${it.disc ? ` -${it.disc}%` : ""} · ${it.id}`);
  }
}

function findDeal() {
  if (flags.slug) return deals[flags.slug] || todayDeals.find((d) => d.slug === flags.slug) || null;
  if (positional) {
    const i = Number(positional);
    if (i >= 1 && i <= todayDeals.length) return todayDeals[i - 1];
  }
  return null;
}

let deal = findDeal();
if (!deal && !flags.id && !flags.q) { printToday(); process.exit(0); }

let item = deal ? items.find((it) => it.id === deal.id) : null;
if (!item && flags.id) {
  const direct = todayDeals.find((d) => d.id === flags.id) || Object.values(deals).find((d) => d.id === flags.id);
  if (direct && !deal) deal = direct;
  item = items.find((it) => it.id === flags.id) || (direct ? { ...direct } : null);
}
if (!item && flags.q) {
  const q = flags.q.toLowerCase();
  const hit = items.filter((it) => (it.reviews || 0) >= 100 && it.url && it.title.toLowerCase().includes(q))
    .sort((a, b) => (b.disc || 0) - (a.disc || 0))[0];
  if (hit) { item = hit; deal = Object.values(deals).find((d) => d.id === hit.id) || todayDeals.find((d) => d.id === hit.id) || null; }
}
if (!item) { console.error("상품을 찾지 못했어요. 인자 없이 실행하면 오늘의 픽 목록을 보여줘요."); process.exit(2); }

const slug = deal?.slug || `d${Date.now().toString(36).slice(-6)}`;
const cut = deal?.cut || cutOf(item.reviews);
const go = deal?.go || `${GO_BASE}/${slug}`;
const goShort = go.replace(/^https?:\/\//, "");
const target = deal?.target || `${SITE_URL}/?cut=${cut}&pid=${encodeURIComponent(item.id)}`;
const disc = item.disc || 0;
const platform = item.platform || "";
const discl = disclosureFor(item.src);
const save = item.orig > item.price ? item.orig - item.price : 0;

// ── 1) 스레드 대본
const shortTitle = item.title.replace(/\s+/g, " ").trim();
const cutTitle = shortTitle.length > 42 ? shortTitle.slice(0, 41) + "…" : shortTitle;
const priceLine = `${disc ? `-${disc}% · ` : ""}${fmt(item.price)}원${item.orig ? ` (정가 ${fmt(item.orig)}원)` : ""}`;
const saveLine = save ? `총 ${fmt(save)}원 절약` : "";
const ratingLine = item.rating ? `평점 ${item.rating}` : "";
const hashTag = `#${platform.replace(/\s/g, "") || "제휴"}`;

const postA = [
  `리뷰 ${fmt(item.reviews)}개 넘는 것만 올려요 👀`,
  "",
  cutTitle,
  `${priceLine}${saveLine ? ` · ${saveLine}` : ""}`,
  `${cut}컷 통과${ratingLine ? ` · ${ratingLine}` : ""}`,
  `👉 ${go}`,
  "",
  `#리뷰컷 #핫딜 #${cut}컷 ${hashTag}`,
  `(${discl})`,
].join("\n");

const postB = [
  `${cut}컷 통과한 상품 하나 골라봤어요 🛒`,
  "",
  `· ${cutTitle}`,
  `· ${priceLine}${disc ? " 🚨" : ""}`,
  `· 리뷰 ${fmt(item.reviews)}개${ratingLine ? ` · ${ratingLine}` : ""}`,
  "",
  `자세히 보기 👉 ${go}`,
  "",
  `#리뷰컷 #${cut}컷 #가성비템 ${hashTag}`,
  `(${discl})`,
].join("\n");

const reply = `리뷰 ${fmt(item.reviews)}개 넘는 것만 모아요. ${cut}컷 전체 목록 → ${SITE_URL}/?cut=${cut}`;
const threadMd = [
  `# 스레드 대본 — ${shortTitle}`,
  `슬러그: ${slug} · ${fmt(item.price)}원 · 리뷰 ${fmt(item.reviews)}개 · ${cut}컷`,
  `카드 이미지: card.png (${flags.ratio === "1:1" ? "1080×1080" : "1080×1350"})`,
  "",
  `## A안 · 정보형 (${postA.length}자)`,
  "",
  "```",
  postA,
  "```",
  "",
  `## B안 · 리스트형 (${postB.length}자)`,
  "",
  "```",
  postB,
  "```",
  "",
  "## 첫 댓글 달기 (선택)",
  "",
  "```",
  reply,
  "```",
  "",
  "## 게시 순서",
  "1. Threads 앱 → 글 작성",
  "2. card.png 첨부",
  "3. A안 또는 B안 붙여넣기 → 게시",
  "4. 첫 댓글에 위 문구 달기 (목록 페이지로 보냄)",
  "",
].join("\n");

const dir = path.join(OUT, "drafts", slug);
fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, "threads.md"), threadMd);

// ── 2) 카드 이미지 (HTML → Chrome 스크린샷)
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const ratio = flags.ratio === "1:1" ? { w: 1080, h: 1080 } : { w: 1080, h: 1350 };
const imgBlock = item.img
  ? `<img class="hero" src="${esc(item.img)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'hero ph',textContent:'🛒'}))">`
  : `<div class="hero ph">🛒</div>`;
const noteShort = item.note && !/수집/.test(item.note) ? item.note : "";
const whyBits = [item.rating ? `평점 ${item.rating}` : "", item.rank ? `${platform.split(" ")[0]} 인기 ${item.rank}위` : "", noteShort].filter(Boolean);
const cardHtml = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
  *{box-sizing:border-box;margin:0;padding:0}
  html,body{width:${ratio.w}px;height:${ratio.h}px;overflow:hidden;background:#0f1115;color:#f2f4f8;font-family:"Pretendard","Malgun Gothic",system-ui,sans-serif;word-break:keep-all}
  .card{width:100%;height:100%;padding:56px 56px 48px;display:flex;flex-direction:column;position:relative;background:radial-gradient(900px 500px at 85% -10%,rgba(255,90,60,.20),transparent 60%),#0f1115}
  .top{display:flex;align-items:center;justify-content:space-between}
  .brand{font-size:36px;font-weight:900;letter-spacing:-1px}
  .brand small{color:#ff5a3c}
  .cut{font-size:30px;font-weight:800;padding:10px 22px;border-radius:999px;background:#1f3b2e;color:#3ddc97}
  .cut.hi{background:#3a2c12;color:#ffc24b}
  .hero{width:100%;height:${ratio.h === 1080 ? 400 : 560}px;object-fit:contain;background:#171a21;border:1px solid #262b36;border-radius:36px;margin-top:40px;padding:28px}
  .hero.ph{display:flex;align-items:center;justify-content:center;font-size:160px}
  .title{margin-top:36px;font-size:46px;font-weight:800;line-height:1.28;letter-spacing:-1px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
  .price{margin-top:22px;display:flex;align-items:baseline;gap:18px;flex-wrap:wrap}
  .price b{font-size:86px;font-weight:900;letter-spacing:-2px}
  .price .off{font-size:52px;font-weight:900;color:#ff5a3c}
  .price s{font-size:34px;color:#9aa3b2}
  .meta{margin-top:16px;font-size:30px;color:#9aa3b2}
  .meta b{color:#f2f4f8}
  .spacer{flex:1}
  .foot{display:flex;align-items:flex-end;justify-content:space-between;gap:20px;border-top:1px solid #262b36;padding-top:26px}
  .url{font-size:40px;font-weight:900;color:#ff5a3c;letter-spacing:-.5px}
  .disc{font-size:22px;color:#9aa3b2;line-height:1.35;text-align:right;max-width:460px}
</style></head><body>
<div class="card">
  <div class="top"><div class="brand">리뷰컷 <small>${cut}</small></div><div class="cut ${cut >= 1000 ? "hi" : ""}">리뷰 ${fmt(item.reviews)}개 · ${cut}컷</div></div>
  ${imgBlock}
  <div class="title">${esc(cutTitle)}</div>
  <div class="price"><b>${fmt(item.price)}원</b>${disc ? `<span class="off">-${disc}%</span>` : ""}${item.orig ? `<s>${fmt(item.orig)}원</s>` : ""}</div>
  <div class="meta">${whyBits.length ? `<b>${esc(whyBits.join(" · "))}</b>` : ""}${save ? `${whyBits.length ? " · " : ""}${fmt(save)}원 절약` : ""}</div>
  <div class="spacer"></div>
  <div class="foot"><div class="url">${esc(goShort)}</div><div class="disc">카드 할인·쿠폰 적용 기준<br>${esc(discl)}</div></div>
</div>
</body></html>`;
const cardPath = path.join(dir, "card.html");
fs.writeFileSync(cardPath, cardHtml);

let png = null;
const ran = await withChrome(async (page) => {
  const ok = await page.goto(pathToFileURL(cardPath).href,
    `document.readyState==='complete' && Array.from(document.images).every(i=>i.complete)`, 15000, 500);
  if (!ok) console.warn("  이미지 로딩이 늦어 그대로 캡처했어요");
  png = await page.screenshot(path.join(dir, "card.png"), { width: ratio.w, height: ratio.h });
  return true;
});
if (ran === null) console.warn("⚠️ Chrome을 찾지 못해 card.png 는 건너뜀 (card.html 열어서 캡처 가능)");

writeJson(path.join(dir, "meta.json"), {
  slug, id: item.id, title: shortTitle, price: item.price, orig: item.orig || 0, disc,
  reviews: item.reviews, cut, platform, src: item.src, go, target,
  image: png || "", createdAt: new Date().toISOString(),
});

console.log(`\n스레드 초안: ${path.relative(ROOT, path.join(dir, "threads.md"))}`);
if (png) console.log(`카드 이미지: ${path.relative(ROOT, png)} (${ratio.w}×${ratio.h})`);
console.log("\n── A안 ──\n" + postA + "\n\n── 첫 댓글 ──\n" + reply);
