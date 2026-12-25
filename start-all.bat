@echo off
chcp 65001 >nul
setlocal
set "PATH=C:\Users\Administrator\.workbuddy\binaries\node\versions\22.23.4-6;%PATH%"
cd /d "%~dp0"

echo [1/5] 启动 PostgreSQL 与 Redis 容器...
pushd server
docker compose up -d --wait
if errorlevel 1 (
  echo [错误] Docker 未启动，请先打开 Docker Desktop 后再双击本脚本。
  pause
  exit /b 1
)

echo [2/5] 同步数据库表结构与种子测试账号...
call npx.cmd prisma db push
call npm.cmd run prisma:seed
popd

echo [3/5] 启动后端 API 服务 (http://127.0.0.1:3001)...
start "Bonbon Backend (3001)" cmd /k "set PATH=C:\Users\Administrator\.workbuddy\binaries\node\versions\22.23.4-6;%%PATH%% && cd /d %~dp0server && npm.cmd run dev"

echo [4/5] 启动可视化数据库后台 Prisma Studio (http://localhost:5555)...
start "Bonbon Prisma Studio (5555)" cmd /k "set PATH=C:\Users\Administrator\.workbuddy\binaries\node\versions\22.23.4-6;%%PATH%% && cd /d %~dp0server && npx.cmd prisma studio --port 5555 --browser none"

echo [5/5] 启动前端开发服务 (http://localhost:5173)...
start "Bonbon Frontend (5173)" cmd /k "set PATH=C:\Users\Administrator\.workbuddy\binaries\node\versions\22.23.4-6;%%PATH%% && cd /d %~dp0 && npm.cmd run dev"

timeout /t 4 >nul
start http://localhost:5173/
start http://localhost:5555/
echo 全部服务已启动完成！
