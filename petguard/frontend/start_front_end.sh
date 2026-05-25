#!/usr/bin/env bash
set -e

cd /home/petecho/petguard/frontend

export PORT=3002

# 给 Next.js 服务端 rewrites 用：从前端容器/运行环境访问后端
export BACKEND_URL="${BACKEND_URL:-http://PetEcho_backend:8765}"

# 给浏览器 WebSocket 用：走 OpenResty 公开域名，不带真实后端端口
export NEXT_PUBLIC_WS_URL="${NEXT_PUBLIC_WS_URL:-wss://petecho.edulearn.cn}"

npm install
npm run build

exec npm run start -- -p 3002 -H 0.0.0.0