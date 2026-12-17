@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "release\PowerHTML\Power HTML.exe" (
  echo 未找到桌面版程序，请先运行：npm run package:win
  pause
  exit /b 1
)
start "" "release\PowerHTML\Power HTML.exe"