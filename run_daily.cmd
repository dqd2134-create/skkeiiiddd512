@echo off
rem 리뷰컷 하루 자동 실행: 자동수집 → 병합 → 오늘의 픽 (Windows 작업 스케줄러용)
chcp 65001 >nul
cd /d "%~dp0"
if not exist out mkdir out
echo ===== %date% %time% ===== >> out\auto.log
node scripts\auto_collect.mjs >> out\auto.log 2>&1
node scripts\collect.mjs --apply >> out\auto.log 2>&1
node scripts\pick.mjs >> out\auto.log 2>&1
