@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo ============================================
echo   Site-Builder SAAS  一键启动
echo ============================================
echo.

echo [1/3] 启动数据库 (PostgreSQL + Redis) ...
docker compose up -d
if errorlevel 1 (
  echo       ^!^! docker 未运行或未安装,数据库未启动 ^(若你用外部 DB 可忽略^)
)

echo [2/3] 后台启动后端 API ^(:3001^) ...
powershell -NoProfile -Command "Start-Process cmd -ArgumentList '/c npm --prefix apps/api run start:dev > _api.log 2>&1' -WindowStyle Hidden"

echo [3/3] 后台启动前端 Web ^(:3000^) ...
powershell -NoProfile -Command "Start-Process cmd -ArgumentList '/c npm --prefix apps/web run dev > _web.log 2>&1' -WindowStyle Hidden"

echo.
echo ============================================
echo   已在后台静默启动 ^(无前台窗口^)
echo.
echo     前端   http://localhost:3000
echo     后端   http://localhost:3001
echo     日志   _web.log  /  _api.log
echo     停止   双击 stop.bat
echo ============================================
echo.
echo 服务约需 10-30 秒就绪,本窗口可直接关闭。
timeout /t 6 >nul
