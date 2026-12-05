#!/usr/bin/env bash
# 姓名：杨楠 | 学号：24001010531 | 时间：2026-12-05
cd "$(dirname "$0")/backend" || exit 1
if [ ! -d node_modules ]; then
  echo "Installing dependencies..."
  npm install
fi
echo "Starting server: http://localhost:8531"
node app.js
