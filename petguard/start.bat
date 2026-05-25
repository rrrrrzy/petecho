@echo off
REM PetGuard — Windows 启动脚本
echo 🐾 ================================
echo    PetGuard — AI 宠物情绪守护系统
echo    Hackathon Demo v0.1.0
echo 🐾 ================================
echo.

echo [1/4] 检查 Python...
python --version
echo.

echo [2/4] 安装后端依赖...
cd backend
pip install -r requirements.txt -q
echo   ✓ 后端依赖就绪
cd ..
echo.

echo [3/4] 安装前端依赖...
cd frontend
call npm install --silent
echo   ✓ 前端依赖就绪
cd ..
echo.

echo [4/4] 启动服务...
echo.
echo   📡 后端: http://localhost:8765
echo   🌐 前端: http://localhost:3000
echo   🎬 Demo WS: ws://localhost:8765/ws/demo
echo.

REM 启动后端（新窗口）
start "PetGuard Backend" cmd /c "cd backend && python main.py"

REM 等待后端就绪
timeout /t 3 /nobreak >nul

REM 启动前端（新窗口）
start "PetGuard Frontend" cmd /c "cd frontend && npm run dev"

echo.
echo ✅ PetGuard 已启动！
echo.
echo 按任意键停止所有服务...
pause >nul

taskkill /F /FI "WINDOWTITLE eq PetGuard*" 2>nul
