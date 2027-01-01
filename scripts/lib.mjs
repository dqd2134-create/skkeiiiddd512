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

// ── 카테고리 분류 ─────────────────────────────────────────────
// 승인 대기 중인 제휴 소스는 수집·노출에서 제외 (site.config.json pendingSources)
export const PENDING = new Set(SITE.pendingSources || []);

// 표시용 카테고리 이름 (사이트 필터·카드 라벨 공용)
export const CAT_LABEL = {
  appliance: "가전·디지털",
  food: "식품",
  fresh: "신선식품",
  beauty: "뷰티",
  home: "생활·주방",
  fashion: "패션",
  sports: "스포츠·레저",
  pet: "반려동물",
  baby: "유아동",
  travel: "여행",
  brand: "브랜드",
  goldbox: "골드박스",
  toss: "토스특가",
};
export function catLabel(cat) { return CAT_LABEL[cat] || "기타"; }

// 상품명 키워드로 세부 카테고리 판정 (골드박스·브랜드·토스처럼 분류가 섞인 피드에만 적용)
const CAT_RULES = [
  ["travel", /호텔|숙소|리조트|펜션|호캉스|해운대|eSIM|이심|유심|로밍|항공|공항|여행|캐리어|호스텔|풀빌라|입장권|종일권|아쿠아리움|워터파크|놀이공원|티켓/],
  ["appliance", /청소기|공기청정|가습기|제습기|노트북|태블릿|모니터|키보드|마우스|충전기|이어폰|헤드폰|스피커|TV|냉장고|세탁기|건조기|에어컨|전자레인지|밥솥|커피머신|드라이기|면도기|워치|프린터|공유기|보조배터리|선풍기|히터|온풍기|아이폰|에어팟|갤럭시|버즈|맥북|아이패드|스마트폰|휴대폰|에어프라이어|인덕션|롤팬|스탠바이미/],
  ["beauty", /세럼|크림|토너|마스크|팔레트|쿠션|선크림|선스틱|샴푸|린스|트리트먼트|향수|클렌징|에센스|앰플|아이섀도|블러셔|네일|립|틴트|파운데이션|화장|뷰티|헤어|바디워시|핸드크림|치약|칫솔|구강/],
  ["food", /라면|과자|커피|녹차|홍차|티백|음료|생수|탄산|콜라|쌀|고기|삼겹|목살|치킨|만두|김치|소스|간장|된장|참기름|우유|계란|빵|시리얼|견과|젤리|초콜릿|캔디|스낵|즉석|도시락|떡|어묵|햄|소시지|치즈|요거트|아이스크림|맥주|소주|와인|비타민|영양제|유산균|오메가|단백질|갈비탕|순대국|국밥/],
  ["home", /수건|타월|커튼|매트리스|침구|이불|베개|수세미|세제|섬유유연제|휴지|화장지|키친타올|키친타월|정리함|수납|선반|욕실|샤워|물티슈|주방|냄비|프라이팬|식기|텀블러|빨래|청소|걸레|방향제|디퓨저|조명|인테리어|커버|러그|매트|소파|책상|의자|화분|옷장|행거|서랍/],
  ["fashion", /원피스|티셔츠|맨투맨|후드|바지|청바지|자켓|패딩|코트|니트|신발|운동화|슬리퍼|부츠|스니커즈|가방|백팩|모자|양말|속옷|브라|팬티|목걸이|귀걸이|반지|시계|벨트|지갑|스카프|장갑/],
  ["sports", /운동|헬스|요가|등산|캠핑|자전거|골프|수영|축구|농구|배드민턴|핫팩|텐트|런닝|조깅|보충제|웨이트|헬멧|킥보드/],
  ["pet", /강아지|고양이|반려|사료|펫|모래/],
  ["baby", /유아|아기|키즈|기저귀|분유|장난감|젖병|유모차/],
];
const GENERIC_CAT = new Set(["goldbox", "brand", "toss", "brandconnect"]);
export function refineCat(title, base) {
  if (base && !GENERIC_CAT.has(base)) return base;
  const t = String(title || "");
  for (const [cat, re] of CAT_RULES) if (re.test(t)) return cat;
  return base || "home";
}

export function cutOf(reviews) {
  const n = Number(reviews || 0);
  if (n >= 1000) return 1000;
  if (n >= 500) return 500;
  if (n >= 100) return 100;
  return 0;
}
