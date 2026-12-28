@echo off
rem ReviewCut daily run: auto collect -> merge -> pick -> deploy go pages (Windows Task Scheduler)
chcp 65001 >nul
cd /d "%~dp0"
if not exist out mkdir out
echo ===== %date% %time% ===== >> out\auto.log
node scripts\auto_collect.mjs >> out\auto.log 2>&1
node scripts\collect.mjs --apply >> out\auto.log 2>&1
node scripts\pick.mjs >> out\auto.log 2>&1
node scripts\deploy_go.mjs >> out\auto.log 2>&1
