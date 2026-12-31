#!/usr/bin/env node
// 오늘의 카톡 카드 한 장을 클립보드에 복사하고 오픈채팅방을 연다 (반자동 발송 보조).
// 사용: node scripts/kakao_card.mjs            -> 오늘 카드 목록
//       node scripts/kakao_card.mjs 1          -> 1번 카드 복사 + 방 열기
//       node scripts/kakao_card.mjs 2 --no-open
//       node scripts/kakao_card.mjs --date=2026-12-31 1
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'site.config.json'), 'utf8'));

function kstDate(d = new Date()) {
  return new Date(d.getTime() + 9 * 3600 * 1000).toISOString().slice(0, 10);
}

const args = process.argv.slice(2);
const dateArg = args.find((a) => a.startsWith('--date='))?.slice(7);
const noOpen = args.includes('--no-open');
const idxArg = args.find((a) => /^\d+$/.test(a));
const date = dateArg || kstDate();
const file = path.join(ROOT, 'out', 'cards', date + '.md');

if (!fs.existsSync(file)) {
  console.error('카드 파일이 없어요: ' + file + ' — 먼저 npm run daily 를 돌려주세요.');
  process.exit(1);
}

const cards = fs
  .readFileSync(file, 'utf8')
  .split(/\n-{3,}\n/)
  .map((s) => s.replace(/^#[^\n]*\n+/, '').trim())
  .filter(Boolean);

if (!cards.length) {
  console.error('오늘 카드가 비어 있어요: ' + file);
  process.exit(1);
}

if (!idxArg) {
  console.log(date + ' 카드 ' + cards.length + '장');
  cards.forEach((c, i) => {
    const title = c.split('\n')[0].replace(/^✅\s*/, '').slice(0, 60);
    console.log('  ' + (i + 1) + '. ' + title);
  });
  console.log('\n복사+방열기: node scripts/kakao_card.mjs <번호>');
  process.exit(0);
}

const n = Number(idxArg);
let card = cards[n - 1];
if (!card) {
  console.error('번호가 범위를 벗어났어요 (1~' + cards.length + ')');
  process.exit(1);
}
// 소개 한 줄·태그가 없는 옛 카드에도 자동으로 붙임
const roomDesc = cfg.roomDesc || '리뷰 100·500·1000컷 통과한 최저가만 · 하루 4번 갱신 · 오늘 픽 전체 → reviewcut.kr';
const roomTags = cfg.roomTags || '#핫딜 #최저가 #특가 #생필품 #리뷰컷';
if (!card.includes(roomTags)) card += '\n💬 ' + roomDesc + '\n' + roomTags;

// 클립보드 복사 (PowerShell Set-Clipboard, 한글 안전)
const ps = spawnSync(
  'powershell',
  ['-NoProfile', '-Command', 'Set-Clipboard -Value $env:RC_CARD'],
  { env: { ...process.env, RC_CARD: card }, encoding: 'utf8' }
);
if (ps.status !== 0) {
  console.error('클립보드 복사 실패:' + (ps.stderr || ''));
  process.exit(1);
}
console.log('[' + n + '/' + cards.length + '] 클립보드 복사 완료 — 방에 Ctrl+V 후 Enter');
console.log(card);

if (!noOpen && cfg.kakaoUrl) {
  spawnSync('cmd', ['/c', 'start', '', cfg.kakaoUrl], { stdio: 'ignore' });
  console.log('\n오픈채팅방 열기: ' + cfg.kakaoUrl);
}
