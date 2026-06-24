@echo off
cd /d "%~dp0"

echo ============================================
echo   Site-Builder SAAS  -  STOP
echo ============================================
echo.

echo [1/2] Killing frontend/backend (ports 3000 / 3001)...
for %%p in (3000 3001) do (
  for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%%p " ^| findstr LISTENING') do (
    taskkill /F /T /PID %%a >nul 2>&1
    if not errorlevel 1 echo        killed port %%p  PID %%a
  )
)

echo [2/2] Stopping database containers...
docker compose stop
if errorlevel 1 echo        WARN: docker not running - skipped

echo.
echo ============================================
echo   Stopped. Containers only stopped, data kept.
echo   To remove containers: docker compose down
echo ============================================
echo.
ping -n 4 127.0.0.1 >nul
