@echo off
setlocal
set "GIT=%LOCALAPPDATA%\Programs\PortableGit\cmd\git.exe"
if not exist "%GIT%" set "GIT=git"
cd /d "%~dp0"
echo.
echo Pushing to GitHub...
"%GIT%" push -u origin main
if errorlevel 1 goto fail
echo.
echo PUSH OK: https://github.com/dqd2134-create/skkeiiiddd512
goto done
:fail
echo.
echo PUSH FAILED - repo must exist and GitHub sign-in must be done.
:done
pause
