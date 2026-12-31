# 로그인 후 배포 체크리스트 (남은 것만)

> 로컬 세팅(2026-12-27 완료): git 저장소 초기화(`main`), 첫 커밋, 원격 `origin` = `https://github.com/dqd2134-create/skkeiiiddd512.git`, PortableGit 설치, `CNAME` = `reviewcut.kr`, `.nojekyll`, `site.config.json` 도메인 입력.
> 아래 4단계는 각각 로그인만 되어 있으면 2~3분이면 끝난다.

## 0. 저장소 만들기 (GitHub, 로그인 후)

- 정확한 이름/설정: 이름 `reviewcut` · **Public** · README **Off** · .gitignore **No** · license **No**
- 주소가 `https://github.com/dqd2134-create/skkeiiiddd512` 인지 확인

## 1. 첫 push (PC 터미널)

```powershell
cd C:\Users\dqd21\.superbot\spaces\sp_my5lbjcczxs8lb\work\reviewcut
.\first_push.cmd
```

- 처음에 Git Credential Manager 창이 뜨면 **Sign in with your browser** → GitHub 로그인.
- 끝나면 Actions 탭에서 `daily.yml`이 보이고, `main` 브랜치에 파일이 올라가 있어야 한다.

## 2. GitHub Pages (저장소 Settings → Pages)

- Source: **Deploy from a branch** → Branch: `main`, 폴더 `/ (root)` → Save
- Custom domain: `reviewcut.kr` → Save (루트 `CNAME` 파일과 일치) → **Enforce HTTPS** 체크
- 잠시 뒤 `https://reviewcut.kr` 로 열리면 성공 (DNS는 3번 먼저 하면 더 빠름)

## 3. Cloudflare DNS (`reviewcut.kr` zone) — 레코드 4개

| 타입 | 이름 | 값 | 프록시 |
|---|---|---|---|
| A | `@` | `185.199.108.153` | DNS only (회색 구름) |
| A | `@` | `185.199.109.153` | DNS only |
| A | `@` | `185.199.110.153` | DNS only |
| A | `@` | `185.199.111.153` | DNS only |
| CNAME | `www` | `dqd2134-create.github.io` | DNS only |

- `go` 레코드는 4번에서 Cloudflare Pages가 자동 생성함 — 직접 만들지 말 것.
- HTTPS 인증서가 다 뜬 뒤에 프록시(주황 구름)를 켜도 됨. 처음엔 DNS only 권장.

## 4. Cloudflare Pages (`go.reviewcut.kr` 단축링크 + OG 카드)

- Workers & Pages → **Create** → **Pages** → **Connect to Git** → `dqd2134-create/skkeiiiddd512` 선택
- 설정:
  - Project name: `reviewcut-go`
  - Framework preset: **None**
  - Build command: (비움)
  - Build output directory: `/`
  - Environment variables: 없음
- 배포 후 → **Custom domains** → `go.reviewcut.kr` 추가 → 자동으로 `CNAME go` 레코드가 생김
- 확인: `https://go.reviewcut.kr/212ott6` → 카톡/브라우저에서 OG 카드 + `reviewcut.kr/?cut=…`로 이동

## 5. (선택, 나중에) Secrets

저장소 Settings → Secrets and variables → Actions:

| Secret | 값 |
|---|---|
| `COUPANG_ACCESS_KEY` | 쿠팡파트너스 Open API ACCESS |
| `COUPANG_SECRET_KEY` | 쿠팡파트너스 Open API SECRET |
| `COUPANG_SUB_ID` | (선택) 예: `reviewcut` |
| `THREADS_USER_ID` / `THREADS_ACCESS_TOKEN` | (안 씀 — 스레드 수동 게시라 불필요) |

## 6. (선택) 제휴링크 연결

`data/affiliates.json`:

```json
{ "oliveyoung": { "A000001004697": "내 올리브영 제휴링크" },
  "ohou": { "1786951": "내 오늘의집 제휴링크" },
  "yeogi": { "70544": "내 여기어때 제휴링크" } }
```

상품 코드는 `data/items.json` 또는 랜딩 카드에서 확인. 비워두면 원본 URL + `utm_source=reviewcut`으로 동작.

## 7. 오픈채팅방 링크

방 만들면 `site.config.json`의 `kakaoUrl`에 넣고 커밋 → 랜딩/소개 페이지 입장 버튼 자동 표시.

## 8. AdSense 승인 후

`site.config.json`의 `adsenseClient`(`ca-pub-…`), `adsenseSlot` 채우고 `ads.txt`의 주석 줄을 pub ID로 교체.

## 부록: PC 자동수집 (이미 세팅됨)

- 작업 스케줄러: `ReviewCut Auto AM` 08:50 / `ReviewCut Auto PM` 17:50 → `run_daily.cmd` → 로그 `out/auto.log`
- 수동 1회: `cd reviewcut; npm run daily`
- GitHub Actions: `.github/workflows/daily.yml` — 첫 push 후부터 KST 09·13·18·22시대 자동 (Secrets 없으면 쿠팡만 이전 수집분 유지)

## 9. HTTPS — Cloudflare 프록시로 켜둠 (모바일 접속)

GitHub Pages 커스텀 도메인 인증서(`*.github.io` 대체 인증서)가 아직 발급되지 않아 `https://reviewcut.kr`가 TLS 오류로 막혔음 →
Cloudflare DNS에서 `reviewcut.kr` A 4개·`www` CNAME을 **프록시(주황 구름) ON** + SSL/TLS **Full** + **Always Use HTTPS ON**으로 전환.

- 이제 `http://reviewcut.kr` → 301 → `https://reviewcut.kr` (엣지 인증서: CN=`reviewcut.kr`, SAN `*.reviewcut.kr`)
- `go.reviewcut.kr`은 Pages 프로젝트(`reviewcut-go`)라 원래 Cloudflare 인증서로 HTTPS 동작
- GitHub Pages 자체 인증서가 나중에 발급되면 SSL/TLS를 **Full (strict)** 로 올려도 됨
- PC 로컬 DNS 캐시 때문에 프록시 전환 직후 몇 분간 옛 GitHub IP가 남을 수 있음(관리자 권한 없이 flushdns 불가 → TTL 300초 뒤 해소)

