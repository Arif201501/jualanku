#!/bin/bash
# JualanKu — pindai pola kredensial di source DAN bundle build (dist).
# Key AI Live bos hanya boleh ada di localStorage HP-nya — tidak pernah di
# repo, source, atau bundle. Pola kunci betulan (sk-..., AIza..., dsb.)
# dicari di dist; pola penugasan literal (apiKey: "...") dicari di source.
set -e
cd "$(dirname "$0")/.."
fail=0
if grep -rE -i "(api[_-]?key|secret|password|token)[[:space:]]*[:=][[:space:]]*['\"][^'\"]{8,}" src public index.html vite.config.js package.json; then
  echo "DITEMUKAN pola kredensial di source — periksa di atas."
  fail=1
fi
# Bundle: pola key provider betulan (OpenRouter sk-or-..., Gemini AIza...,
# generic sk-...). Nama field seperti "apiKey" saja bukan temuan — yang
# dicari nilai kuncinya.
if [ -d dist ] && grep -rEo "(sk-or-[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{10,}|xox[baprs]-[A-Za-z0-9-]{8,}|ghp_[A-Za-z0-9]{20,})" dist 2>/dev/null; then
  echo "DITEMUKAN pola kunci API di bundle dist/ — periksa di atas."
  fail=1
fi
if [ "$fail" = 1 ]; then
  exit 1
else
  echo "tidak ada secret yang cocok pola (source + bundle)"
fi
