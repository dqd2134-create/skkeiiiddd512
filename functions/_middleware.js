// Cloudflare Pages Function — go.reviewcut.kr/{slug}
// OG 카드(상품명/가격/리뷰컷)를 심고 location.replace 로 랜딩에 넘김(히스토리 안 남김)
import deals from "../data/deals.json" with { type: "json" };

function esc(s) { return String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); }

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const slug = url.pathname.replace(/^\/+|\/+$/g, "");
  const d = deals[slug];
  if (!d) {
    return new Response("<!doctype html><meta charset=utf-8><title>리뷰컷</title><p>없는 링크예요. <a href='https://reviewcut.kr'>리뷰컷으로 가기</a></p>", {
      status: 404, headers: { "content-type": "text/html; charset=utf-8" },
    });
  }
  const origin = url.origin;
  const title = `[리뷰 ${Number(d.reviews || 0).toLocaleString("ko-KR")}개 통과] ${d.title}`.slice(0, 70);
  const desc = `${d.disc ? `-${d.disc}% · ` : ""}${Number(d.price).toLocaleString("ko-KR")}원 · ${d.cut}컷 통과 · ${d.platform}`;
  const img = d.img ? (d.img.startsWith("http") ? d.img : origin + d.img) : `${origin}/og-default.png`;
  const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8">
<meta name="robots" content="noindex">
<title>${esc(title)}</title>
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(img)}">
<meta property="og:url" content="${esc(d.target)}">
<meta name="twitter:card" content="summary_large_image">
<script>location.replace(${JSON.stringify(d.target)});</script>
</head><body><a href="${esc(d.target)}">리뷰컷에서 보기</a></body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=300" } });
}
