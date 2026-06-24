@echo off
cd /d "%~dp0"
if not exist ".run" mkdir ".run"

echo ============================================
echo   Site-Builder SAAS  -  START
echo ============================================
echo.

echo [1/3] Starting database (PostgreSQL + Redis)...
docker compose up -d
if errorlevel 1 echo        WARN: docker not running/installed - DB skipped (ok if you use external DB)

echo [2/3] Starting backend API (port 3001) in background...
powershell -NoProfile -Command "(Start-Process cmd -ArgumentList '/c npm --prefix apps/api run start:dev > _api.log 2>&1' -WindowStyle Hidden -PassThru).Id | Set-Content -Encoding ascii '.run\api.pid'"

echo       waiting for API to compile before starting Web (avoids tsc contention)...
ping -n 9 127.0.0.1 >nul

echo [3/3] Starting frontend Web (port 3200) in background...
powershell -NoProfile -Command "(Start-Process cmd -ArgumentList '/c npm --prefix apps/web run dev > _web.log 2>&1' -WindowStyle Hidden -PassThru).Id | Set-Content -Encoding ascii '.run\web.pid'"

echo.
echo ============================================
echo   Started in background (no foreground window)
echo.
echo     Frontend  http://localhost:3200
echo     Backend   http://localhost:3001
echo     Logs      _web.log  /  _api.log
echo     Stop      double-click stop.bat
echo ============================================
echo.
echo Services need ~15-40s to be ready. You can close this window.
ping -n 6 127.0.0.1 >nul
