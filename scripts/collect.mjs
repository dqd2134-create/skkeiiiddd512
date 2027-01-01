// 상품 수집 → data/items.json
//  - 쿠팡: Open API(키 있을 때만) — 골드박스 + 카테고리 베스트 자동
//  - 네이버 브랜드커넥트/여행커넥트/브랜드커넥트/토스쉐어: 공개 상품 API가 없어서
//    data/manual/<feed>.json 에 북마클릿(tools/bookmarklet.js)으로 붙여넣은 항목을 읽음 (반자동)
//  - 리뷰 수는 data/reviews.json (pid → 개수) 을 병합
// 사용: node scripts/collect.mjs [--apply]   (--apply 없으면 preview/ 에만 씀)
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DATA, ROOT, readJson, writeJson, kstYmd, kstLabel, fmt, parsePack, cutOf, refineCat, PENDING } from "./lib.mjs";

const ACCESS = process.env.COUPANG_ACCESS_KEY || "";
const SECRET = process.env.COUPANG_SECRET_KEY || "";
const SUB_ID = process.env.COUPANG_SUB_ID || "";
const APPLY = process.argv.includes("--apply");
const HOST = "https://api-gateway.coupang.com";
const BASE = "/v2/providers/affiliate_open_api/apis/openapi";

const SOURCES = [
  { cat: "goldbox", prefix: "gb", platform: "쿠팡 골드박스", label: "골드박스", path: "/products/goldbox", limit: 0 },
  { cat: "appliance", prefix: "ap", platform: "쿠팡 가전·디지털", label: "가전디지털 베스트", path: "/products/bestcategories/1016", limit: 50 },
  { cat: "food", prefix: "fd", platform: "쿠팡 식품", label: "식품 베스트", path: "/products/bestcategories/1012", limit: 100 },
  { cat: "beauty", prefix: "bt", platform: "쿠팡 뷰티·건강", label: "뷰티 베스트", path: "/products/bestcategories/1010", limit: 50 },
  { cat: "home", prefix: "hm", platform: "쿠팡 생활·주방", label: "생활용품 베스트", path: "/products/bestcategories/1014", limit: 30 },
  { cat: "home", prefix: "hm", platform: "쿠팡 생활·주방", label: "주방용품 베스트", path: "/products/bestcategories/1013", limit: 30 },
  { cat: "fashion", prefix: "fs", platform: "쿠팡 패션", label: "여성패션 베스트", path: "/products/bestcategories/1001", limit: 30 },
  { cat: "sports", prefix: "sp", platform: "쿠팡 스포츠·레저", label: "스포츠·레저 베스트", path: "/products/bestcategories/1017", limit: 30 },
  { cat: "pet", prefix: "pt", platform: "쿠팡 반려동물", label: "반려동물 베스트", path: "/products/bestcategories/1029", limit: 30 },
];

// 반자동 피드: 파일 이름 → 메타 (유효시간 지나면 자동 제외)
const FEEDS = [
  { file: "naver-brand.json", src: "naver-bc", platform: "네이버 브랜드커넥트", cat: "brand", ttlHours: 24 * 14 },
  { file: "naver-travel.json", src: "naver-travel", platform: "네이버 여행커넥트", cat: "travel", ttlHours: 24 * 7 },
  { file: "brandconnect.json", auto: "brandconnect.json", src: "brandconnect", platform: "네이버 쇼핑 커넥트", cat: "brand", ttlHours: 24 * 14 },
  { file: "oliveyoung.json", auto: "oliveyoung.json", src: "oliveyoung", platform: "올리브영 쇼핑 큐레이터", cat: "beauty", ttlHours: 24 * 14 },
  { file: "ohou.json", auto: "ohou.json", src: "ohou", platform: "오늘의집 큐레이터", cat: "home", ttlHours: 24 * 14 },
  { file: "yeogi.json", auto: "yeogi.json", src: "yeogi", platform: "여기어때 마케팅 파트너", cat: "travel", ttlHours: 24 * 7 },
  { file: "toss.json", src: "toss", platform: "토스 쇼핑 쉐어", cat: "toss", ttlHours: 48 },
];

function signedDate() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, "0");
  return `${String(d.getUTCFullYear()).slice(2)}${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}T${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
}
function authHeader(method, pathName, query) {
  const dt = signedDate();
  const sig = crypto.createHmac("sha256", SECRET).update(dt + method + pathName + query).digest("hex");
  return `CEA algorithm=HmacSHA256, access-key=${ACCESS}, signed-date=${dt}, signature=${sig}`;
}
async function call(pathName, params) {
  const q = new URLSearchParams(params).toString();
  for (const base of [BASE, BASE + "/v1"]) {
    const full = base + pathName;
    try {
      const res = await fetch(HOST + full + (q ? "?" + q : ""), {
        headers: { Authorization: authHeader("GET", full, q), "Content-Type": "application/json;charset=UTF-8" },
      });
      const body = await res.json().catch(() => null);
      if (res.status === 404) continue;
      return { status: res.status, body };
    } catch (e) {
      return { status: 0, body: { rMessage: e.message } };
    }
  }
  return { status: 404, body: null };
}
const asList = (body) => {
  const d = body?.data;
  if (Array.isArray(d)) return d;
  return Array.isArray(d?.productData) ? d.productData : [];
};

function coupangItem(src, p, i) {
  const price = Number(p.productPrice) || 0;
  const orig = Number(p.originalPrice ?? p.basePrice ?? 0) || 0;
  let disc = Number(p.discountRate ?? 0) || 0;
  if (!disc && orig > price && price > 0) disc = Math.round((1 - price / orig) * 100);
  return {
    id: `cp_${String(p.productId ?? `${src.prefix}_${i + 1}`)}`,
    src: "coupang",
    platform: src.platform,
    cat: refineCat(String(p.productName || ""), src.cat),
    title: String(p.productName || "").trim(),
    price,
    orig: orig > price ? orig : 0,
    disc: orig > price ? disc : 0,
    img: p.productImage || "",
    url: p.productUrl || "",
    addedAt: new Date().toISOString(),
    note: p.isRocket ? "로켓배송" : "",
  };
}

async function fetchCoupang() {
  if (!ACCESS || !SECRET) return null;
  const out = [];
  for (const src of SOURCES) {
    const params = { imageSize: "512x512" };
    if (src.limit) params.limit = String(src.limit);
    if (SUB_ID) params.subId = SUB_ID;
    const { status, body } = await call(src.path, params);
    const list = status === 200 && body?.rCode === "0" ? asList(body) : [];
    const seen = new Set(out.map((x) => x.id));
    list.forEach((p, i) => {
      const it = coupangItem(src, p, i);
      if (it.title && it.url && it.price > 0 && !seen.has(it.id)) { out.push(it); seen.add(it.id); }
    });
  }
  return out;
}

function feedItems(now) {
  const out = [];
  for (const f of FEEDS) {
    if (PENDING.has(f.src)) continue; // 승인 대기 소스는 오늘 픽·랜딩에서 제외
    const manualRows = readJson(path.join(DATA, "manual", f.file), []);
    const autoRows = f.auto ? readJson(path.join(DATA, "auto", f.auto), []) : [];
    const rows = [...(Array.isArray(autoRows) ? autoRows : []), ...(Array.isArray(manualRows) ? manualRows : [])];
    rows.forEach((r, i) => {
      const title = String(r.title || "").trim();
      if (!title || !r.url) return;
      if (/example\.com|AF0000000|example123|\/example\//i.test(String(r.url))) return; // 예시 자리표시자 링크 제외
      const added = r.addedAt ? Date.parse(r.addedAt) : now;
      if (now - added > f.ttlHours * 3600 * 1000) return;
      const price = Number(r.price) || 0;
      const orig = Number(r.orig) || 0;
      const pack = parsePack(title);
      out.push({
        id: r.id || `${f.src}_${crypto.createHash("sha1").update(r.url).digest("hex").slice(0, 8)}`,
        src: f.src,
        platform: r.platform || f.platform,
        cat: refineCat(title, r.cat || f.cat),
        title,
        price,
        orig: orig > price ? orig : 0,
        disc: orig > price ? Math.round((1 - price / orig) * 100) : Number(r.disc) || 0,
        img: r.img || "",
        url: r.url,
        addedAt: new Date(added).toISOString(),
        note: r.note || (pack ? `${pack.total}${pack.unit} 기준 단가 계산 가능` : ""),
        reviews: Number(r.reviews) || 0,
        rating: Number(r.rating) || 0,
      });
    });
  }
  return out;
}

async function main() {
  const now = Date.now();
  const prev = readJson(path.join(DATA, "items.json"), { items: [] }).items || [];
  const reviews = readJson(path.join(DATA, "reviews.json"), {});
  const manual = feedItems(now);
  const cp = await fetchCoupang();
  const coupang = cp === null
    ? prev.filter((it) => it.src === "coupang").map((it) => ({ ...it, cat: refineCat(it.title, it.cat) })) // 키 없으면 지난 수집분 유지(카테고리는 재분류)
    : cp;
  const all = [...coupang, ...manual];
  const seen = new Set();
  const items = [];
  for (const it of all) {
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    const rv = Number(reviews[it.id] ?? it.reviews ?? 0);
    const { addedAt, ...rest } = it;
    items.push({ ...rest, reviews: rv, cut: cutOf(rv), addedAt: it.addedAt || new Date(now).toISOString() });
  }
  const payload = { updatedAt: new Date(now).toISOString(), dateLabel: kstLabel(), count: items.length, items };
  writeJson(path.join(ROOT, "preview", "items.preview.json"), payload);
  const bySrc = {};
  for (const it of items) bySrc[it.src] = (bySrc[it.src] || 0) + 1;
  console.log(`수집 ${items.length}개 (${kstYmd()}):`, JSON.stringify(bySrc));
  if (cp === null) console.log("쿠팡 키 없음 → 지난 쿠팡 상품 유지");
  const cutCount = { 100: 0, 500: 0, 1000: 0, 0: 0 };
  for (const it of items) cutCount[it.cut]++;
  console.log("컷 분포:", JSON.stringify(cutCount));
  const top = items.filter((x) => x.disc > 0).sort((a, b) => b.disc - a.disc).slice(0, 5);
  for (const t of top) console.log(` - [${t.src}] ${t.title.slice(0, 40)} ${fmt(t.price)}원 -${t.disc}% 리뷰 ${t.reviews}`);
  if (APPLY) { writeJson(path.join(DATA, "items.json"), payload); console.log("data/items.json 반영 완료"); }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
