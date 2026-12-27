// 북마클릿 — 상품 페이지에서 한 번 눌러 JSON 한 줄을 클립보드에 복사
// 설치: 크롬 북마크 URL 칸에  javascript:(async()=>{ ... })()  형태로 붙여넣기
// (아래 소스를 minify 없이 그대로 http://encipher.it 같은 곳에서 한 줄로 만들거나, 콘솔에서 실행)
// 복사된 줄을 data/manual/<피드>.json 배열에 붙여넣고 커밋하면 다음 수집에 자동 포함됩니다.
(async () => {
  const t = document.title.replace(/\s*[-|:].*(쿠팡|네이버|토스|Coupang|NAVER).*$/i, "").trim();
  const meta = (p) => document.querySelector(`meta[property="${p}"],meta[name="${p}"]`)?.content || "";
  const body = document.body.innerText;
  const num = (s) => Number(String(s || "").replace(/[^\d]/g, ""));
  const priceM = body.match(/(\d{1,3}(?:,\d{3})+|\d+)\s*원/);
  const reviewM = body.match(/(?:상품평|리뷰|구매평)\s*[\(\s]*([\d,]{2,})/);
  const ratingM = body.match(/([1-5]\.\d)\s*(?:점|\/5|\()/);
  const json = {
    title: (meta("og:title") || t).slice(0, 90),
    price: num(priceM?.[1]),
    orig: 0,
    reviews: num(reviewM?.[1]),
    rating: Number(ratingM?.[1] || 0),
    url: location.href, // 제휴 링크 파라미터를 살리려고 쿼리스트링까지 그대로 복사
    img: meta("og:image"),
    addedAt: new Date().toISOString(),
  };
  try { await navigator.clipboard.writeText(JSON.stringify(json)); alert("복사됨:\n" + JSON.stringify(json)); }
  catch { prompt("복사하세요:", JSON.stringify(json)); }
})();
