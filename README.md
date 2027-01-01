# 리뷰컷 (reviewcut.kr) — 자동수집·선별·카톡카드·스레드 템플릿

## 구조

```
카톡/스레드  →  go.reviewcut.kr/{slug}  (CF Pages Function: OG 카드 + location.replace)
             →  reviewcut.kr/?cut=500&pid=...  (index.html, GitHub Pages)
             →  제휴 딥링크 (같은 탭 <a href>, subid/utm 자동)
```

| 파일 | 역할 |
|---|---|
| `index.html` | 랜딩. 100/500/1000컷 탭(replaceState), `pid` 핀 고정, 뒤로가기 복귀 강조, 카드별 이유 한 줄, FAQ, 애드센스 자리 분리 |
| `guide.html` · `about.html` · `privacy.html` · `404.html` | 애드센스 심사용 콘텐츠 페이지(컷 기준·소개·개인정보처리방침·404) |
| `assets/style.css` | 공용 스타일 |
| `robots.txt` · `sitemap.xml` · `ads.txt` | 검색/광고 설정 파일 (`ads.txt`는 승인 후 pub ID로 교체) |
| `functions/_middleware.js` | `go.reviewcut.kr/{slug}` → `data/deals.json`에서 OG 조립 후 랜딩으로 리다이렉트 (애드센스 0) |
| `scripts/draft.mjs` | 스레드 수동 게시용 대본(A/B안+첫 댓글) + 카드 이미지 PNG(1080×1350 / `--ratio=1:1`) |
| `scripts/auto_collect.mjs` | **자동수집**: 오늘의집(인기상품) · 올리브영(판매랭킹+상세 리뷰수/평점) · 여기어때(국내숙소) · **네이버 브랜드커넥트(쇼핑 커넥트 상품찾기 + 링크 발급/복사)** → `data/auto/*.json` |
| `scripts/browser.mjs` | 자동수집용 Chrome 제어(창 숨김 headful, CDP). Chrome 없으면 올리브영/여기어때만 건너뜀 |
| `scripts/collect.mjs` | 쿠팡 Open API(키 있을 때) + 자동/수동 피드 + `data/reviews.json` 병합 → `data/items.json` |
| `scripts/pick.mjs` | 앵커 1 + 생필품 2 + 다른 플랫폼 1 → `data/deals.json`, `out/cards/`, `out/threads/` |
| `scripts/add_manual.mjs` | 수동 피드에 상품 1개 추가 (네이버·브랜드커넥트·토스 등) |
| `scripts/threads_post.mjs` | Meta Threads API 게시 (`--post`, 없으면 미리보기) |
| `tools/bookmarklet.js` | 상품 페이지에서 제목·가격·리뷰·URL 한 줄 JSON 복사 |
| `run_daily.cmd` | PC 작업 스케줄러용: 자동수집 → collect --apply → pick |
| `.github/workflows/daily.yml` | KST 09·13·18·22시 자동 실행(수집→선별→스레드→커밋) |

## 내가 채우는 정보 (이것만)

| 무엇 | 어디에 | 비고 |
|---|---|---|
| 사이트/단축 도메인 | `site.config.json` (`siteUrl`, `goBase`) | 도메인 바꿀 때 여기 한 곳만 |
| 제휴 링크(상품별로 바꿀 때) | `data/affiliates.json` | `{"oliveyoung":{"상품코드":"내 제휴링크"}, "ohou":{"상품ID":"…"}, "yeogi":{"숙소ID":"…"}}` — 없으면 원본 URL+utm으로 자동 |
| 네이버·브랜드커넥트·토스 상품 | `data/manual/*.json` 또는 `npm run add -- <피드> …` | 북마클릿 1클릭 |
| 쿠팡 | GitHub Secrets `COUPANG_ACCESS_KEY` / `COUPANG_SECRET_KEY` (+선택 `COUPANG_SUB_ID`) | 있으면 자동, 없으면 지난 수집분 유지 |
| 리뷰 수 수동 보정 | `data/reviews.json` (`{"id": 1240}`) | 자동수집이 리뷰수를 못 읽는 상품만 |
| 오픈채팅방 링크 | `site.config.json` 의 `kakaoUrl` | 채우면 랜딩·소개 페이지에 입장 버튼 자동 표시 |
| 문의 이메일 | `site.config.json` 의 `contactEmail` | 없으면 오픈채팅 안내로 대체 |
| 애드센스(승인 후) | `site.config.json` 의 `adsenseClient`(`ca-pub-…`), `adsenseSlot` | 채우면 `.ad` 자리에 광고 코드 자동 삽입. `ads.txt`도 같이 수정 |
| 스레드 게시 | **수동** — `npm run draft -- 1` 로 대본+카드 이미지 뽑아서 앱에 붙여넣기 | (자동 게시는 `THREADS_USER_ID`/`THREADS_ACCESS_TOKEN` 넣으면 선택 사용) |

자동수집이 붙는 피드: `ohou`(오늘의집) · `oliveyoung` · `yeogi` · `brandconnect`(네이버 쇼핑 커넥트).
수동만 있는 피드: `naver-brand` · `naver-travel` · `toss`.

- **브랜드커넥트 자동수집**은 PC의 전용 크롬 프로필(`%LOCALAPPDATA%\\reviewcut\\naver-profile`)에 네이버 로그인이 돼 있어야 돈다. 프로필 경로를 바꾸려면 `RC_NAVER_PROFILE`, 크리에이터 ID를 바꾸려면 `BRANDCONNECT_CREATOR` 환경변수.
  - 상품 카드 60개 중 `--limit`(기본 12)개를 상세페이지에서 '링크 발급/복사' 클릭 → 클립보드의 `naver.me/…` 링크를 그대로 `url` 로 저장.
  - GitHub Actions(Ubuntu)에는 이 프로필이 없어서 brandconnect는 건너뛰고, PC 스케줄러가 받은 `data/auto/brandconnect.json` 을 그대로 씀(14일 TTL).
  - 로그인이 풀리면 `brandconnect 실패: … 로딩 실패` 로그가 남고 이전 수집분이 유지됨 → 전용 프로필 창에서 다시 QR 로그인.

## 매일 자동 실행

- **GitHub Actions**: `.github/workflows/daily.yml` (KST 09·13·18·22시대, 중복 가드). `data/auto/`까지 커밋됨.
- **PC 작업 스케줄러**: `run_daily.cmd` 등록(아침 08:50 / 저녁 17:50) → 로그 `out/auto.log`.
  - 올리브영·여기어때는 Cloudflare 봇 차단 때문에 PC의 실제 Chrome(창 숨김 headful)으로 읽음. Chrome 경로가 다르면 `CHROME_PATH` 환경변수.
  - 저장소 루트에서 한 번에: `npm run daily`

## 활성 제휴 소스 / 승인 대기 (`site.config.json` → `pendingSources`)

- **지금 도는 소스**: 쿠팡(Open API) · 네이버 쇼핑 커넥트(브랜드커넥트 자동) · 오늘의집(자동수집) · 토스 쇼핑 쉐어(`data/manual/toss.json`, 48시간 TTL)
- **승인 대기**: `pendingSources: ["oliveyoung", "yeogi"]` — 수집은 계속되지만 `collect.mjs`와 `index.html`이 랜딩·오늘의 픽에서 자동 제외. 승인되면 배열에서 빼고 커밋하면 끝.
- **랜딩(네이버 쇼핑 검색 스타일)**: 상단 검색바(`?q=`) · 카테고리 칩(`?cat=`) · 컷 탭(`?cut=`) · 정렬(`?sort=rank|review|disc|low|high|new`) · 40개씩 더 보기.
- **카테고리 자동 분류**: `scripts/lib.mjs`의 `refineCat(title, base)`이 상품명 키워드로 가전·식품·뷰티·생활·패션·스포츠·반려동물·여행·유아동으로 나눔 (골드박스·브랜드·토스처럼 분류가 섞인 피드에 적용). 표시 이름은 `CAT_LABEL`.

## 세팅 순서 (도메인만 씌우면 끝)

> 로컬 git 저장소·첫 커밋·origin(`https://github.com/dqd2134-create/skkeiiiddd512.git`)은 이미 세팅됨. 로그인 후 남은 단계는 [`docs/deploy.md`](docs/deploy.md) 참고.

1. GitHub 저장소 생성(public `dqd2134-create/skkeiiiddd512`) → `first_push.cmd` 로 push → Settings > Pages: main / root, Custom domain `reviewcut.kr` (`CNAME` 파일 이미 있음), Enforce HTTPS
2. Cloudflare DNS(`reviewcut.kr` zone): `A @` → GitHub Pages 4개 IP(DNS only), `CNAME www` → `dqd2134-create.github.io`
3. Cloudflare Pages 프로젝트: 이 저장소 연결(빌드 명령 없음, 출력 `/`) → Custom domains `go.reviewcut.kr`
4. Secrets 등록: `COUPANG_ACCESS_KEY`, `COUPANG_SECRET_KEY`(선택 `COUPANG_SUB_ID`), 스레드 쓰면 `THREADS_USER_ID`, `THREADS_ACCESS_TOKEN`
5. 로컬 확인: `npm run daily` → `data/items.json`·`data/deals.json`·`out/` 확인
6. Actions → daily.yml → Run workflow(`apply=true`, `post=false`)로 첫 반영 확인

## 스레드 수동 게시 (대본 + 이미지)

```powershell
npm run draft            # 오늘의 픽 번호 목록 보기
npm run draft -- 1       # 1번 상품 → out/drafts/<슬러그>/threads.md + card.png
npm run draft -- --q=세럼 # 제목 검색
npm run draft -- 1 --ratio=1:1
```

- `threads.md`: A안(정보형)·B안(리스트형) 대본 + 첫 댓글 문구
- `card.png`: 1080×1350(기본 4:5) 카드 이미지 — Threads 앱에 첨부
- 카톡 카드 문구는 `out/cards/<날짜>.md` 그대로 복사

## 애드센스 승인 준비 (지금 상태)

- 콘텐츠 페이지 4개 준비됨: `index.html`(상품 카드+이유 한 줄+FAQ), `guide.html`(컷 기준·단가 계산·FAQ), `about.html`(소개·편집 원칙), `privacy.html`(쿠키·AdSense 고지)
- `ads.txt`는 주석 상태 — 승인 후 `adsenseClient`와 함께 pub ID로 교체
- 승인 전에는 `site.config.json`의 `adsenseClient`를 비워두세요(광고 자리만 안내 박스로 표시)

## 수동 피드 형식 (`data/manual/*.json`)

```json
[{ "title":"상품명", "price":27900, "orig":38000, "reviews":1280, "rating":4.8,
   "url":"https://…", "img":"", "cat":"beauty", "addedAt":"2026-12-27T00:00:00.000Z" }]
```

- `naver-brand.json`(14일 유지) · `naver-travel.json`(7일) · `brandconnect.json`(14일) · `oliveyoung.json`(14일) · `ohou.json`(14일) · `yeogi.json`(7일) · `toss.json`(48시간)
- 리뷰 100개 미만은 랜딩·선별에서 자동 제외

```powershell
node scripts/add_manual.mjs oliveyoung --json '<북마클릿 JSON>' --url '<올리브영 제휴 링크>'
node scripts/add_manual.mjs yeogi "<여기어때 제휴 링크>" "부산 해운대 호텔 1박" 89000 --orig 149000 --reviews 1230
```

## 주의

- `go.` 페이지엔 애드센스 0. 광고는 `index.html`의 `.ad` 자리(별도 블록)만.
- 카톡 자동 발송은 넣지 않음 — `out/cards/`의 문구를 복사해 수동 발송.
- 매 딜 카드에 대가성 고지 문구 유지.
- 각 쇼핑몰 랭킹 페이지 구조가 바뀌면 해당 소스만 실패하고 이전 `data/auto/*.json`을 유지함(파이프라인은 안 멈춤).

## go 단축링크 재배포

- npm run deploy:go → data/deals.json·functions/_middleware.js 를 _cf/go-deploy 에 동기화 후 wrangler pages deploy (reviewcut-go) 실행
- PC run_daily.cmd(08:50/17:50)에 포함. wrangler 로그인은 이 PC에 저장돼 있음

