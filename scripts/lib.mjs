// 공용 도우미: 날짜(KST), 슬러그, JSON 읽기/쓰기, 제휴 링크 빌더
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

export const ROOT = process.cwd();
export const DATA = path.join(ROOT, "data");
export const OUT = path.join(ROOT, "out");
// 도메인·사이트 주소는 site.config.json 하나만 고치면 전체(카드 링크·랜딩 URL)에 반영됨
export const SITE = (() => {
  try { return JSON.parse(fs.readFileSync(path.join(ROOT, "site.config.json"), "utf8")); } catch { return {}; }
})();
export const SITE_URL = String(SITE.siteUrl || "https://reviewcut.kr").replace(/\/+$/, "");
export const GO_BASE = String(SITE.goBase || "https://go.reviewcut.kr").replace(/\/+$/, "");
// 오픈채팅방 소개 한 줄 · 검색 태그 (카톡 카드 하단에 자동으로 붙음)
export const ROOM_DESC = String(SITE.roomDesc || "리뷰 100·500·1000컷 통과한 최저가만 · 하루 4번 갱신 · 오늘 픽 전체 → reviewcut.kr");
export const ROOM_TAGS = String(SITE.roomTags || "#핫딜 #최저가 #특가 #생필품 #리뷰컷");

export function readJson(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}
export function writeJson(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + "\n");
}

export function kstNow() { return new Date(Date.now() + 9 * 3600 * 1000); }
export function kstYmd(d = kstNow()) { return d.toISOString().slice(0, 10); }
export function kstLabel(d = kstNow()) { return `${d.getUTCMonth() + 1}월 ${d.getUTCDate()}일`; }

export const fmt = (n) => Number(n || 0).toLocaleString("ko-KR");

// 같은 상품은 같은 id → 같은 슬러그. 날짜를 섞어 매일 새 링크를 만들되 7자리 base36.
export function slugFor(id, ymd) {
  const h = crypto.createHash("sha1").update(`${ymd}:${id}`).digest();
  const n = h.readUIntBE(0, 6);
  return n.toString(36).padStart(7, "0").slice(0, 7);
}

// 제휴 링크에 subid(쿠팡) / utm(기타) 를 붙여 딜별 클릭 추적
export function trackedUrl(item, slug) {
  const url = String(item.url || "");
  if (!url) return "";
  try {
    const u = new URL(url);
    if (u.hostname.includes("coupang.com")) {
      u.searchParams.set("subid", `rc_${slug}`);
    } else if (!u.searchParams.has("utm_source")) {
      u.searchParams.set("utm_source", "reviewcut");
      u.searchParams.set("utm_medium", `rc_${slug}`);
    }
    return u.toString();
  } catch { return url; }
}

// 상품명에서 리뷰/평점/단가 힌트 추출 (feeds 간편 입력용)
export function parsePack(title) {
  const m = String(title).match(/(\d+(?:\.\d+)?)\s*(ml|l|g|kg|매|롤|개|입|포|병|캔|정)\s*[x×*]\s*(\d+)/i);
  if (!m) return null;
  const unitMap = { ml: 0.001, l: 1, g: 0.001, kg: 1 };
  const qty = Number(m[1]) * (unitMap[m[2].toLowerCase()] ?? 1);
  const mult = Number(m[3]);
  if (!qty || !mult) return null;
  return { total: qty * mult, unit: m[2].toLowerCase() };
}

// 제휴 프로그램별 대가성 고지 문구 (카톡 카드·스레드 글 하단)
const DISCLOSURE = {
  coupang: "쿠팡파트너스 활동의 일환으로 수수료를 받습니다",
  "naver-bc": "네이버 브랜드커넥트 활동의 일환으로 수수료를 받을 수 있습니다",
  "naver-travel": "네이버 여행커넥트 활동의 일환으로 수수료를 받을 수 있습니다",
  brandconnect: "이 포스팅은 네이버 쇼핑 커넥트 활동의 일환으로, 판매 발생 시 수수료를 제공받습니다",
  oliveyoung: "올리브영 쇼핑 큐레이터 활동의 일환으로 수수료를 받을 수 있습니다",
  ohou: "오늘의집 큐레이터 활동의 일환으로 수수료를 받을 수 있습니다",
  yeogi: "여기어때 마케팅 파트너 활동의 일환으로 수수료를 받을 수 있습니다",
  toss: "토스 쇼핑 쉐어 활동의 일환으로 수수료를 받을 수 있습니다",
};
export function disclosureFor(src) {
  return DISCLOSURE[src] || "제휴 활동의 일환으로 수수료를 받을 수 있습니다";
}
export const DISCLOSURE_ALL = "쿠팡파트너스·네이버·올리브영·오늘의집·여기어때·토스쇼핑 쉐어 등 제휴 활동의 일환으로 수수료를 받습니다";

export function cutOf(reviews) {
  const n = Number(reviews || 0);
  if (n >= 1000) return 1000;
  if (n >= 500) return 500;
  if (n >= 100) return 100;
  return 0;
}
