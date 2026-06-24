@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ============================================
echo   Site-Builder SAAS  停止
echo ============================================
echo.

echo [1/2] 结束前端/后端进程 ^(端口 3000 / 3001^) ...
for %%p in (3000 3001) do (
  for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%%p " ^| findstr LISTENING') do (
    taskkill /F /T /PID %%a >nul 2>&1
    if not errorlevel 1 echo       已结束端口 %%p 的进程 PID %%a
  )
)

echo [2/2] 停止数据库容器 ...
docker compose stop
if errorlevel 1 (
  echo       ^!^! docker 未运行,跳过容器停止
)

echo.
echo ============================================
echo   已停止。容器仅 stop,数据保留。
echo   如需彻底清理容器请手动: docker compose down
echo ============================================
echo.
timeout /t 4 >nul
