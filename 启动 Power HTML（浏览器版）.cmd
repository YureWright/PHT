@echo off
chcp 65001 >nul
cd /d "%~dp0"
if not exist "node_modules\express\package.json" (
  echo [Power HTML] 首次运行：正在安装依赖，请稍候…
  call npm install --no-audit --no-fund
  if errorlevel 1 (
    echo 依赖安装失败，请确认已安装 Node.js 18+ 并检查网络。
    pause
    exit /b 1
  )
)
if not exist "dist\index.html" (
  echo [Power HTML] 正在构建前端…
  call npm run build
  if errorlevel 1 (
    echo 构建失败。
    pause
    exit /b 1
  )
)
echo [Power HTML] 正在启动本地服务并打开浏览器（http://127.0.0.1:4173）…
set POWERHTML_OPEN=1
node server\index.mjs
if errorlevel 1 (
  echo.
  echo 启动失败：如 4173 端口已被占用，请关闭已运行的 Power HTML 后重试。
  pause
)