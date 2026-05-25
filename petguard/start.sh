#!/bin/bash
# PetGuard — 一键启动脚本
# 使用方法: bash start.sh

set -e

echo "🐾 ================================"
echo "   PetGuard — AI 宠物情绪守护系统"
echo "   Hackathon Demo v0.1.0"
echo "🐾 ================================"
echo ""

# 颜色
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m'

# 1. 检查 Python
echo -e "${BLUE}[1/4]${NC} 检查 Python 环境..."
python3 --version || python --version
echo ""

# 2. 安装后端依赖
echo -e "${BLUE}[2/4]${NC} 安装后端依赖..."
cd backend
pip install -r requirements.txt -q 2>/dev/null || pip3 install -r requirements.txt -q
echo -e "${GREEN}  ✓ 后端依赖就绪${NC}"
cd ..
echo ""

# 3. 安装前端依赖
echo -e "${BLUE}[3/4]${NC} 安装前端依赖..."
cd frontend
npm install --silent 2>/dev/null || npm install
echo -e "${GREEN}  ✓ 前端依赖就绪${NC}"
cd ..
echo ""

# 4. 启动服务
echo -e "${BLUE}[4/4]${NC} 启动服务..."
echo ""
echo -e "${YELLOW}  📡 后端服务:${NC} http://localhost:8765"
echo -e "${YELLOW}  📡 API 文档:${NC} http://localhost:8765/docs"
echo -e "${YELLOW}  🌐 前端页面:${NC} http://localhost:3000"
echo -e "${YELLOW}  🏪 宠物店页:${NC} http://localhost:3000/pet-shop"
echo -e "${YELLOW}  🎬 Demo WS:${NC} ws://localhost:8765/ws/demo"
echo ""

# 后台启动后端
cd backend
python3 main.py &
BACKEND_PID=$!
cd ..

# 等待后端就绪
sleep 2

# 启动前端
cd frontend
npm run dev &
FRONTEND_PID=$!
cd ..

echo ""
echo -e "${GREEN}✅ PetGuard 已启动！${NC}"
echo ""
echo "  Demo 控制："
echo "    新开终端执行："
echo "    python3 -c \"import asyncio; from demo_controller import DemoController; from state_machine import get_inference_engine; c=DemoController(get_inference_engine()); asyncio.run(c.start())\""
echo ""
echo "  或通过 WebSocket 发送："
echo "    {\"action\":\"start\"}"
echo ""
echo "  按 Ctrl+C 停止所有服务"

# 捕获退出信号
cleanup() {
    echo ""
    echo "🛑 正在停止服务..."
    kill $BACKEND_PID 2>/dev/null
    kill $FRONTEND_PID 2>/dev/null
    echo "✅ 已停止"
    exit 0
}
trap cleanup SIGINT SIGTERM

# 等待
wait
