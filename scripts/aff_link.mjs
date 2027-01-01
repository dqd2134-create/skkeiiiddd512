// 자동수집 상품에 내 제휴링크 연결: data/affiliates.json (플랫폼 → 상품코드 → 링크)
// 사용 1) node scripts/aff_link.mjs                              → 오늘 자동수집 상품 + 링크 등록 여부
// 사용 2) node scripts/aff_link.mjs ohou 345755 "https://..."    → 링크 등록
// 사용 3) node scripts/aff_link.mjs ohou 345755 --del            → 링크 삭제(원본 URL로 되돌림)
import path from "node:path";
import { DATA, readJson, writeJson, fmt } from "./lib.mjs";

const PLATFORMS = {
  oliveyoung: { file: "oliveyoung.json", label: "올리브영 쇼핑 큐레이터" },
  ohou: { file: "ohou.json", label: "오늘의집 큐레이터" },
  yeogi: { file: "yeogi.json", label: "여기어때 마케팅 파트너" },
};
const AFF_FILE = path.join(DATA, "affiliates.json");
const aff = readJson(AFF_FILE, { oliveyoung: {}, ohou: {}, yeogi: {} });

const argv = process.argv.slice(2);
const [platform, key, link] = argv;

if (!platform) {
  for (const [src, meta] of Object.entries(PLATFORMS)) {
    const rows = readJson(path.join(DATA, "auto", meta.file), []);
    const map = aff[src] || {};
    console.log(`\n[${meta.label}] ${rows.length}개 · 링크등록 ${rows.filter((r) => map[String(r.key)]).length}개`);
    rows
      .slice()
      .sort((a, b) => (a.rank || 99) - (b.rank || 99))
      .slice(0, 10)
      .forEach((r) => {
        const mark = map[String(r.key)] ? "링크O" : "미등록";
        console.log(`  ${mark} [${r.key}] ${String(r.title || "").slice(0, 48)} · ${fmt(r.price)}원 · 리뷰 ${fmt(r.reviews)}`);
      });
  }
  console.log("\n등록: node scripts/aff_link.mjs <oliveyoung|ohou|yeogi> <상품코드> \"<내 제휴링크>\"");
  console.log("등록 후: npm run daily → 링크가 상품 url 로 붙어 카드·랜딩에 반영\n");
  process.exit(0);
}

if (!PLATFORMS[platform]) {
  console.error(`플랫폼 이름이 필요해요: ${Object.keys(PLATFORMS).join(" | ")}`);
  process.exit(2);
}
if (!key) {
  console.error("상품코드가 필요해요 (npm run aff 로 목록 확인)");
  process.exit(2);
}
aff[platform] = aff[platform] || {};

if (link === "--del") {
  delete aff[platform][String(key)];
  writeJson(AFF_FILE, aff);
  console.log(`삭제: ${platform} ${key} → 원본 URL + utm 으로 동작`);
  process.exit(0);
}
if (!/^https?:\/\//i.test(String(link || ""))) {
  console.error("제휴링크(http로 시작하는 전체 URL)가 필요해요");
  process.exit(2);
}
aff[platform][String(key)] = link;
writeJson(AFF_FILE, aff);
console.log(`등록: ${platform} ${key} → ${link}`);
console.log("이제 npm run daily 를 돌리면 이 상품의 url 이 내 제휴링크로 바뀝니다 (utm_source=reviewcut 자동 첨부).");
