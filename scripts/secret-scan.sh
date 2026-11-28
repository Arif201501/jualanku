#!/bin/bash
# JualanKu — pindai pola kredensial di source (bukan di node_modules/dist).
set -e
cd "$(dirname "$0")/.."
if grep -rE -i "(api[_-]?key|secret|password|token)[[:space:]]*[:=][[:space:]]*['\"][^'\"]{8,}" src public index.html vite.config.js package.json; then
  echo "DITEMUKAN pola kredensial — periksa di atas."
  exit 1
else
  echo "tidak ada secret yang cocok pola"
fi
