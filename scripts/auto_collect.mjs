// 제휴사 공개 랭킹 자동 수집 → data/auto/<source>.json
//  - ohou:      https://ohou.se/store?sort=ranking  (__NEXT_DATA__ 인기상품 카드, 일반 fetch)
//  - oliveyoung: https://www.oliveyoung.co.kr/store/main/getBestList.do (Chrome headful + 상세페이지 리뷰수/평점)
//  - yeogi:     https://www.yeogi.com/domestic-accommodations (Chrome headful + __NEXT_DATA__)
//  - brandconnect: https://brandconnect.naver.com/{creator}/affiliate/products (로그인 프로필 naver-profile, 상세 '링크 발급/복사' → 클립보드)
// 제휴 링크가 상품별로 따로 필요하면 data/affiliates.json 에 상품키→제휴링크 를 넣으면 그걸 url 로 씀.
// 사용: node scripts/auto_collect.mjs [ohou,oliveyoung,yeogi,brandconnect] [--limit=12]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DATA, ROOT, readJson, writeJson } from "./lib.mjs";
import { withChrome } from "./browser.mjs";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36";
const argv = process.argv.slice(2);
const flags = Object.fromEntries(argv.filter((a) => a.startsWith("--")).map((a) => a.slice(2).split("=")));
const only = argv.find((a) => !a.startsWith("--"));
const onlySet = only ? new Set(only.split(",")) : null;
const LIMIT = Number(flags.limit) || 12;
const AUTO_DIR = path.join(DATA, "auto");
const AFF = readJson(path.join(DATA, "affiliates.json"), {});
const affUrl = (src, key, fallback) => (AFF?.[src]?.[String(key)] || fallback);

const num = (v) => Number(String(v ?? "").replace(/[^\d.]/g, "")) || 0;
const nextData = (html) => {
  const m = html.match(/<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/);
  return m ? JSON.parse(m[1]) : null;
};
const decode = (s) => String(s || "").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();

// ── 오늘의집: 인기상품 카드 20개
async function collectOhou() {
  const res = await fetch("https://ohou.se/store?sort=ranking", { headers: { "user-agent": UA, "accept-language": "ko-KR,ko;q=0.9" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const nd = nextData(await res.text());
  const comps = nd?.props?.pageProps?.initialShoppingHomeData?.body?.components || [];
  const rows = [];
  for (const c of comps) {
    for (const wrap of c.odsCardContainer?.items || []) {
      const card = wrap.odsCard;
      if (!card || !card.landingUrl) continue;
      const content = card.content || [];
      const titlePart = content.find((x) => x.type === "PRODUCT_TITLE");
      const pricePart = content.find((x) => x.type === "PRICE")?.price;
      const reviewPart = content.find((x) => x.type === "REVIEW");
      if (!titlePart || titlePart.isAd) continue;
      const id = card.log?.object?.objectId || (card.landingUrl.match(/productions\/(\d+)/) || [])[1];
      const price = num(pricePart?.sellingPrice);
      const orig = num(pricePart?.originalPrice);
      if (!id || !price) continue;
      const img = (card.media || []).find((m) => m.type === "THUMBNAIL")?.imageUrl || "";
      rows.push({
        key: String(id),
        id: `ohou_${id}`,
        title: [titlePart.brandName, titlePart.productName].filter(Boolean).join(" ").trim(),
        price,
        orig: orig > price ? orig : 0,
        disc: orig > price ? Math.round((1 - price / orig) * 100) : num(pricePart?.discountRate),
        reviews: num(reviewPart?.reviewCount),
        rating: num(reviewPart?.averageRating),
        img,
        url: affUrl("ohou", id, `https://ohou.se/productions/${id}/selling`),
        cat: "home",
        platform: "오늘의집 큐레이터",
        note: "오늘의집 인기상품 랭킹 자동수집",
        rank: rows.length + 1,
        addedAt: new Date().toISOString(),
      });
    }
  }
  return rows.slice(0, Math.max(LIMIT, 20));
}

// ── 올리브영: 판매랭킹 전체(개인화 없음) → 상세페이지에서 리뷰수·평점
const OY_LIST = "https://www.oliveyoung.co.kr/store/main/getBestList.do";
const OY_GOODS = (no) => `https://www.oliveyoung.co.kr/store/goods/getGoodsDetail.do?goodsNo=${no}`;

function parseOyList(html) {
  const out = [];
  const chunks = html.split(/<li[\s>]/).slice(1);
  for (const ch of chunks) {
    const no = (ch.match(/data-ref-goodsno="(A\d+)"/) || [])[1];
    const name = decode((ch.match(/class="tx_name">([\s\S]*?)<\/p>/) || [])[1]);
    if (!no || !name) continue;
    const brand = decode((ch.match(/class="tx_brand">([\s\S]*?)<\/span>/) || [])[1]);
    const prices = [...ch.matchAll(/class="tx_(org|cur)">[\s\S]*?class="tx_num">([\d,]+)</g)];
    const org = num(prices.find((p) => p[1] === "org")?.[2]);
    const cur = num(prices.find((p) => p[1] === "cur")?.[2]);
    const img = decode((ch.match(/<img[^>]+src="([^"]+)"/) || [])[1]);
    if (!cur || out.some((x) => x.key === no)) continue;
    out.push({ key: no, title: [brand, name].filter(Boolean).join(" ").trim(), price: cur, orig: org > cur ? org : 0, img, rank: out.length + 1 });
  }
  return out;
}

async function collectOliveyoung(page) {
  const listHtml = await page.html();
  const list = parseOyList(listHtml).slice(0, Math.min(LIMIT, 10));
  if (!list.length) throw new Error("랭킹 목록 파싱 0개 (차단 페이지일 수 있음)");
  // 상세페이지는 실제 내비게이션(JS 렌더) 후에야 리뷰수가 붙어서 상품별로 순차 방문
  const rows = [];
  for (const it of list) {
    let reviews = 0, rating = 0;
    try {
      await page.goto(OY_GOODS(it.key), `document.documentElement.outerHTML.includes("ReviewArea_review-count")`, 18000, 400);
      const d = await page.html();
      reviews = num((d.match(/ReviewArea_review-count[^>]*>[\s\S]*?<span>([\d,]+)<\/span>/) || d.match(/GoodsDetailTabs_review-count[^>]*>([\d,]+)</) || d.match(/리뷰\s*<span>([\d,]+)<\/span>건/) || [])[1]);
      rating = num((d.match(/oyblind">평점<\/span>([\d.]+)/) || [])[1]);
    } catch (e) { console.error(`  oliveyoung 상세 ${it.key} 실패: ${e.message}`); }
    rows.push({
      key: it.key,
      id: `oy_${it.key}`,
      title: it.title,
      price: it.price,
      orig: it.orig,
      disc: it.orig > it.price ? Math.round((1 - it.price / it.orig) * 100) : 0,
      reviews,
      rating,
      img: it.img,
      url: affUrl("oliveyoung", it.key, OY_GOODS(it.key)),
      cat: "beauty",
      platform: "올리브영 쇼핑 큐레이터",
      note: "올리브영 판매랭킹 자동수집",
      rank: it.rank,
      addedAt: new Date().toISOString(),
    });
  }
  return rows;
}

// ── 여기어때: 국내숙소 목록 (리뷰 많은 순/추천) → 최저가 객실
const YEOGI_LIST = "https://www.yeogi.com/domestic-accommodations";

function collectYeogiFromHtml(html) {
  const nd = nextData(html);
  const arr = nd?.props?.pageProps?.accommodationsData || [];
  if (!arr.length) throw new Error("숙소 목록 파싱 0개 (차단 페이지일 수 있음)");
  const rows = [];
  for (const it of arr) {
    const m = it.meta || {};
    const rooms = [it.room?.stay, it.room?.rent].filter((r) => r && r.price && r.status === "SALE" && num(r.price.discountPrice) > 0);
    if (!rooms.length) continue;
    rooms.sort((a, b) => num(a.price.discountPrice) - num(b.price.discountPrice));
    const rm = rooms[0];
    const price = num(rm.price.discountPrice);
    const orig = num(rm.price.strikePrice);
    const id = m.id;
    rows.push({
      key: String(id),
      id: `yg_${id}`,
      title: `${m.name} · ${rm.title || "객실"} ${rm.name || ""}`.trim(),
      price,
      orig: orig > price ? orig : 0,
      disc: orig > price ? Math.round((1 - price / orig) * 100) : num(rm.price.discountRate),
      reviews: num(m.review?.count),
      rating: Math.round(num(m.review?.rate) / 2 * 10) / 10,
      img: m.newImages?.[0] || m.images?.[0] || "",
      url: affUrl("yeogi", id, `https://www.yeogi.com/domestic-accommodations/${id}`),
      cat: "travel",
      platform: "여기어때 마케팅 파트너",
      note: [m.grade, m.address?.address, m.address?.traffic].filter(Boolean).join(" · "),
      rank: rows.length + 1,
      addedAt: new Date().toISOString(),
    });
  }
  return rows;
}

// ── 네이버 브랜드커넥트(쇼핑 커넥트): 로그인된 전용 프로필(naver-profile)의 '상품 찾기'
//    카드(제목·가격·리뷰·평점·수수료) 파싱 → 상세페이지의 '링크 발급/복사' 클릭 → 클립보드에서 링크(naver.me/…) 획득
const BC_CREATOR = process.env.BRANDCONNECT_CREATOR || "1014000140879168";
const BC_BASE = `https://brandconnect.naver.com/${BC_CREATOR}`;
const BC_PROFILE = process.env.RC_NAVER_PROFILE || path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "reviewcut", "naver-profile");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const bcCat = (title, labels) => {
  const t = `${title} ${labels.join(" ")}`;
  if (/여행|숙소|호텔|티켓|이심|eSIM|유심/i.test(t)) return "travel";
  if (/세럼|크림|화장|뷰티|마스크|샴푸|퍼퓸|디퓨저|핸드워시|칫솔|에센스/.test(t)) return "beauty";
  if (/햇반|한우|단백|음료|푸드|식품|육회|치즈|커피/.test(t)) return "food";
  return "brand";
};

function parseBcCard({ href, text, img }) {
  const key = (String(href || "").match(/\/affiliate\/products\/(\d+)/) || [])[1];
  const lines = String(text || "").split("\n").map((s) => s.trim()).filter(Boolean);
  if (!key || lines.length < 4) return null;
  const flat = lines.join("\n");
  const title = lines[lines.length - 3];
  const rating = num(lines[lines.length - 2]);
  const reviews = num((flat.match(/리뷰\s*([\d,]+)/) || [])[1]);
  const commission = num((flat.match(/수수료\s*(\d+(?:\.\d+)?)\s*%/) || [])[1]);
  const orig = num((flat.match(/판매가\s*([\d,]+)\s*원?/) || [])[1]);
  const sale = num((flat.match(/할인가\s*([\d,]+)/) || [])[1]);
  const price = sale || num((flat.match(/([\d,]+)\s*\n?\s*원(?:\n|$)/) || [])[1]);
  if (!title || !price) return null;
  const disc = num((flat.match(/할인율\s*(\d+)\s*%/) || [])[1]) || (orig > price ? Math.round((1 - price / orig) * 100) : 0);
  const labels = lines.slice(0, lines.indexOf(title)).filter((s) => !/수수료|판매가|할인|원$|^[\d,.]+$|^%$|^NEW$/.test(s));
  const cat = bcCat(title, labels);
  return {
    key,
    id: `bc_${key}`,
    title,
    price,
    orig: orig > price ? orig : 0,
    disc,
    reviews,
    rating,
    commission,
    img: img || "",
    cat,
    platform: "네이버 쇼핑 커넥트",
    note: `브랜드커넥트 쇼핑커넥트 · 수수료 ${commission}%`,
    addedAt: new Date().toISOString(),
  };
}

async function collectBrandconnect(page) {
  const ok = await page.goto(`${BC_BASE}/affiliate/products`,
    `document.body.innerText.includes("상품 찾기") && document.querySelectorAll('a[href*="/affiliate/products/"]').length > 3`, 30000, 2500);
  if (!ok) throw new Error("브랜드커넥트 상품찾기 로딩 실패 (로그인 만료?)");
  await wait(1500);
  const raw = await page.eval(`JSON.stringify(Array.from(document.querySelectorAll('a[href]')).filter(a => /\\/affiliate\\/products\\/\\d+$/.test(a.getAttribute('href') || '')).map(a => { const im = a.querySelector('img'); return { href: a.getAttribute('href'), text: a.innerText, img: im ? (im.getAttribute('data-src') || im.getAttribute('src') || '') : '' }; }))`);
  const cards = JSON.parse(raw || "[]").map(parseBcCard).filter(Boolean);
  if (!cards.length) throw new Error("브랜드커넥트 상품 카드 0개");
  await page.focus();
  await page.grantClipboard("https://brandconnect.naver.com");
  const rows = [];
  for (const c of cards.slice(0, Math.min(LIMIT, cards.length))) {
    let url = "";
    try {
      const before = await page.readClipboard();
      const ok2 = await page.goto(`${BC_BASE}/affiliate/products/${c.key}`,
        `document.body.innerText.includes("링크 발급") || document.body.innerText.includes("링크 복사")`, 25000, 1000);
      if (ok2) {
        const clicked = await page.eval("(() => { const b = Array.from(document.querySelectorAll('button')).find(x => /링크\\s*(발급|복사)/.test((x.innerText || '').trim())); if (!b) return false; b.click(); return true; })()");
        if (clicked) {
          for (let i = 0; i < 10; i++) {
            await wait(350);
            const clip = await page.readClipboard();
            if (/^https?:\/\/(naver\.me|brandconnect\.naver\.com|link\.naver)/.test(clip)) { url = clip; break; }
          }
        }
      }
    } catch (e) { console.error(`  brandconnect 링크 ${c.key} 실패: ${e.message}`); }
    rows.push({ ...c, url: url || affUrl("brandconnect", c.key, `${BC_BASE}/affiliate/products/${c.key}`), rank: rows.length + 1 });
  }
  return rows;
}

async function main() {
  const want = (s) => !onlySet || onlySet.has(s);
  const summary = {};
  const save = (src, rows) => {
    if (!rows?.length) return;
    writeJson(path.join(AUTO_DIR, `${src}.json`), rows);
    summary[src] = rows.length;
  };

  if (want("ohou")) {
    try { save("ohou", await collectOhou()); } catch (e) { console.error("ohou 실패:", e.message); }
  }
  const needBrowser = want("oliveyoung") || want("yeogi");
  if (needBrowser) {
    const ran = await withChrome(async (page) => {
      if (want("oliveyoung")) {
        try {
          const ok = await page.goto(OY_LIST, `document.documentElement.outerHTML.includes("getGoodsDetail")`, 25000);
          if (!ok) throw new Error("랭킹 목록 로딩 실패(차단)");
          save("oliveyoung", await collectOliveyoung(page));
        } catch (e) { console.error("oliveyoung 실패:", e.message); }
      }
      if (want("yeogi")) {
        try {
          const ok = await page.goto(YEOGI_LIST, `document.documentElement.outerHTML.includes("accommodationsData")`, 25000);
          if (!ok) throw new Error("숙소 목록 로딩 실패(차단)");
          save("yeogi", collectYeogiFromHtml(await page.html()));
        } catch (e) { console.error("yeogi 실패:", e.message); }
      }
    });
    if (ran === null) console.error("Chrome 없음 → oliveyoung/yeogi 건너뜀");
  }
  if (want("brandconnect")) {
    if (!fs.existsSync(BC_PROFILE)) console.error(`brandconnect: 로그인 프로필 없음 (${BC_PROFILE}) → 먼저 새 창에서 로그인 필요`);
    else {
      const ran = await withChrome(async (page) => {
        try { save("brandconnect", await collectBrandconnect(page)); } catch (e) { console.error("brandconnect 실패:", e.message); }
      }, { profile: BC_PROFILE });
      if (ran === null) console.error("Chrome 없음 → brandconnect 건너뜀");
    }
  }

  for (const [src, n] of Object.entries(summary)) {
    const rows = readJson(path.join(AUTO_DIR, `${src}.json`), []);
    console.log(`[auto] ${src}: ${n}개 (리뷰100+ ${rows.filter((r) => r.reviews >= 100).length})`);
    for (const r of rows.slice(0, 3)) console.log(`   - ${r.title.slice(0, 36)} · ${r.price.toLocaleString("ko-KR")}원${r.disc ? ` -${r.disc}%` : ""} · 리뷰 ${r.reviews}`);
  }
  if (!Object.keys(summary).length) { console.error("자동수집 결과 0개"); process.exitCode = 1; }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
