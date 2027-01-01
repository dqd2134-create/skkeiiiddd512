// 오늘의 딜 선별 → deals.json + 카톡 카드 + 스레드 글
// 규칙: 메인 앵커 1 (고가·고할인) + 생필품 2 (단가·리뷰) + 브랜드/토스/여행 1 (있으면)
//       최근 3일 올린 상품은 제외, 리뷰 100개 미만 제외
import fs from "node:fs";
import path from "node:path";
import { DATA, OUT, ROOT, SITE_URL, GO_BASE, ROOM_DESC, ROOM_TAGS, readJson, writeJson, kstYmd, kstLabel, fmt, slugFor, trackedUrl, cutOf, disclosureFor, DISCLOSURE_ALL, catLabel } from "./lib.mjs";

const YMD = kstYmd();
const LABEL = kstLabel();
const DAY = 24 * 3600 * 1000;

const items = (readJson(path.join(DATA, "items.json"), { items: [] }).items || []).filter((it) => it.url && it.price > 0 && it.reviews >= 100);
const history = readJson(path.join(OUT, "history.json"), {});
const recent = new Set();
for (const [d, ids] of Object.entries(history)) {
  if (YMD === d || Math.abs(Date.parse(YMD) - Date.parse(d)) <= 3 * DAY) for (const id of ids) recent.add(id);
}
const pool = items.filter((it) => !recent.has(it.id));
const used = new Set();
const take = (list) => { const it = list.find((x) => !used.has(x.id)); if (it) used.add(it.id); return it; };

const scoreStaple = (it) => (it.disc || 0) * 0.5 + Math.log10(Math.max(it.reviews, 10)) * 12 - it.price / 12000;
const anchor = take(pool.filter((it) => it.price >= 30000 && it.disc >= 30).sort((a, b) => (b.disc * Math.log10(b.reviews + 10)) - (a.disc * Math.log10(a.reviews + 10))));
const staples = pool
  .filter((it) => it.price >= 5000 && it.price <= 25000 && ["food", "home", "beauty", "fresh"].includes(it.cat))
  .sort((a, b) => scoreStaple(b) - scoreStaple(a));
const staplePicks = [];
for (let i = 0; i < 2; i++) { const it = take(staples); if (it) staplePicks.push(it); }
const usedSrc = new Set([anchor, ...staplePicks].filter(Boolean).map((x) => x.src));
const specialPool = pool.filter((it) => ["brand", "travel", "toss", "brandconnect"].includes(it.cat) || !["coupang"].includes(it.src)).sort((a, b) => scoreStaple(b) - scoreStaple(a));
// 오늘 다른 플랫폼(출처)이 하나도 안 뽑혔으면 그 출처를 우선 선택
const special = take(specialPool.filter((it) => !usedSrc.has(it.src))) || take(specialPool);
const picked = [anchor, ...staplePicks, special].filter(Boolean);

if (!picked.length) { console.error("뽑을 상품이 없어요. data/items.json 과 reviews.json 을 확인하세요."); process.exit(2); }

const deals = readJson(path.join(DATA, "deals.json"), {});
const today = [];
for (const it of picked) {
  const slug = slugFor(it.id, YMD);
  const cut = cutOf(it.reviews);
  const go = `${GO_BASE}/${slug}`;
  const target = `${SITE_URL}/?cut=${cut}&pid=${encodeURIComponent(it.id)}&slug=${slug}`;
  deals[slug] = {
    id: it.id, slug, cut, title: it.title, platform: it.platform, src: it.src, cat: it.cat,
    price: it.price, orig: it.orig || 0, disc: it.disc || 0,
    reviews: it.reviews, img: it.img || "", target,
    dealUrl: trackedUrl(it, slug), createdAt: new Date().toISOString(),
  };
  today.push({ ...deals[slug], go });
}
writeJson(path.join(DATA, "deals.json"), deals);
history[YMD] = today.map((d) => d.id);
for (const d of Object.keys(history)) if (Math.abs(Date.parse(YMD) - Date.parse(d)) > 7 * DAY) delete history[d];
writeJson(path.join(OUT, "history.json"), history);
writeJson(path.join(OUT, "today.json"), { date: YMD, label: LABEL, deals: today });

const cards = [];
const threads = [];
for (const d of today) {
  const head = d.disc ? `-${d.disc}% · ${fmt(d.price)}원` : `${fmt(d.price)}원`;
  const discl = disclosureFor(d.src);
  cards.push([
    `✅ ${d.title}`,
    `↳ 리뷰 ${fmt(d.reviews)}개 통과 (${d.cut}컷) · ${head} 🚨`,
    `🔗 ${d.go}`,
    `✔️ 카드 할인·쿠폰 적용 기준 · ${d.platform} · ${catLabel(d.cat)}`,
    `📌 ${discl}`,
    `💬 ${ROOM_DESC}`,
    ROOM_TAGS,
  ].join("\n"));
  threads.push({
    slug: d.slug,
    text: [
      `리뷰 ${fmt(d.reviews)}개 넘는 것만 올려요 👀`,
      "",
      `${d.title.slice(0, 44)}`,
      `${head} · ${d.cut}컷 통과`,
      `👉 ${d.go}`,
      "",
      `#리뷰컷 #핫딜 #${d.cut}컷 #${catLabel(d.cat).replace(/[·\s]/g, "")} #${d.platform.replace(/\s/g, "")}`,
      `(${discl})`,
    ].join("\n"),
  });
}
// 묶음 글 1개: 오늘 3~4개 한 번에
const roundup = [
  `${LABEL} 리뷰 ${Math.min(...today.map((d) => d.cut))}컷 이상만 골랐어요 🛒`,
  "",
  ...today.map((d, i) => `${i + 1}. ${d.title.slice(0, 30)} ${d.disc ? `-${d.disc}%` : ""} ${fmt(d.price)}원`),
  "",
  `전체 보기 👉 ${GO_BASE}/${today[0].slug}`,
  `#리뷰컷 #핫딜 #살림템 #쿠팡특가`,
  `(${DISCLOSURE_ALL})`,
].join("\n");

fs.mkdirSync(path.join(OUT, "cards"), { recursive: true });
fs.mkdirSync(path.join(OUT, "threads"), { recursive: true });
fs.writeFileSync(path.join(OUT, "cards", `${YMD}.md`), `# ${LABEL} 카톡 딜 카드\n\n` + cards.join("\n\n---\n\n") + "\n");
fs.writeFileSync(path.join(OUT, "threads", `${YMD}.md`), `# ${LABEL} 스레드 글\n\n` + threads.map((t) => `## ${t.slug} (${t.text.length}자)\n\n${t.text}`).join("\n\n") + `\n\n## 묶음 (${roundup.length}자)\n\n${roundup}\n`);
writeJson(path.join(OUT, "threads", `${YMD}.json`), { date: YMD, posts: [...threads.map((t) => t.text), roundup] });
console.log(`오늘의 픽 ${today.length}개 (${YMD})`);
for (const d of today) console.log(` - [${d.platform}] ${d.title.slice(0, 40)} / ${fmt(d.price)}원 / -${d.disc}% / 리뷰 ${d.reviews} → ${d.go}`);
console.log(`카드: out/cards/${YMD}.md · 스레드: out/threads/${YMD}.md`);
