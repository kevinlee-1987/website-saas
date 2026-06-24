@echo off
cd /d "%~dp0"

echo ============================================
echo   Site-Builder SAAS  -  STOP
echo ============================================
echo.

echo [1/3] Killing by recorded PID (whole process tree)...
if exist ".run\api.pid" (
  for /f "usebackq" %%i in (".run\api.pid") do taskkill /F /T /PID %%i >nul 2>&1
  del ".run\api.pid" >nul 2>&1
)
if exist ".run\web.pid" (
  for /f "usebackq" %%i in (".run\web.pid") do taskkill /F /T /PID %%i >nul 2>&1
  del ".run\web.pid" >nul 2>&1
)

echo [2/3] Port fallback (3200 / 3001)...
for %%p in (3200 3001) do (
  for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":%%p " ^| findstr LISTENING') do (
    taskkill /F /T /PID %%a >nul 2>&1
    if not errorlevel 1 echo        killed port %%p  PID %%a
  )
)

echo [3/3] Stopping database containers...
docker compose stop
if errorlevel 1 echo        WARN: docker not running - skipped

echo.
echo ============================================
echo   Stopped. Containers only stopped, data kept.
echo   To remove containers: docker compose down
echo ============================================
echo.
ping -n 4 127.0.0.1 >nul
