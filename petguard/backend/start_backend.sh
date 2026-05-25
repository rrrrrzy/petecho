#!/usr/bin/env bash
set -e

cd /home/petecho/petguard/backend

python -m pip install -r requirements.txt

exec python -m uvicorn main:app \
  --host 0.0.0.0 \
  --port 8765