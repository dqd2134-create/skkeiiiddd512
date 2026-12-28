@echo off
rem 리뷰컷 첫 push: PortableGit 경로로 origin(main) 푸시
setlocal
set "GIT=%LOCALAPPDATA%\Programs\PortableGit\cmd\git.exe"
if not exist "%GIT%" set "GIT=git"
cd /d "%~dp0"
"%GIT%" push -u origin main
if errorlevel 1 (
  echo.
  echo push 실패 — GitHub 저장소 dqd2134-create/skkeiiiddd512 가 만들어졌는지, 로그인이 됐는지 확인하세요.
) else (
  echo.
  echo push 완료: https://github.com/dqd2134-create/skkeiiiddd512
)
pause
