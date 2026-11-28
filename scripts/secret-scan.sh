#!/usr/bin/env bash
# scripts/secret-scan.sh — JualanKu v2 (Programer 2).
# Grep pola secret di src/ + public/ + tests/ (+ dist/ bila ada).
# Aturan: TIDAK BOLEH ada key LLM bawaan di mana pun — key LLM Live hanya
# dari localStorage pengguna, tidak pernah di repo/bundle.
# Keluar 1 + tampilkan kecocokan bila ada; keluar 0 + "BERSIH" bila tidak ada.
# Pola yang dicek (nilai, bukan sekadar kata):
#   - key LLM: sk-or-, sk-ant-, sk-proj-, sk- panjang, AIza (Google), xai-
#   - key layanan: ghp_/github_pat_, xox[baprs]-, AKIA (AWS)
#   - private key PEM, token Bearer
#   - penetapan kredensial dengan nilai kuotasi: api_key/api-key/token/
#     secret/password = "nilai" (min. 6 karakter — string kosong lolos)
# Pola ditulis supaya kata umum ("password" di label UI, "token" di teks
# bantuan) TIDAK ikut kena — hanya penetapan dengan nilai yang dicari.
# Catatan: file script ini sendiri TIDAK dipindai (berisi pola sebagai literal).
set -u
cd "$(dirname "$0")/.."

DIRS="src public tests"
[ -d dist ] && DIRS="$DIRS dist"

PATTERN='sk-or-[A-Za-z0-9]{8,}|sk-ant-[A-Za-z0-9_-]{8,}|sk-proj-[A-Za-z0-9_-]{8,}|sk-[A-Za-z0-9]{16,}|AIza[0-9A-Za-z_-]{20,}|xai-[A-Za-z0-9]{8,}|ghp_[A-Za-z0-9]{20,}|github_pat_[A-Za-z0-9_]{20,}|xox[baprs]-[A-Za-z0-9-]{8,}|AKIA[0-9A-Z]{16}|-----BEGIN (RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----|Bearer [A-Za-z0-9._-]{16,}|(api[_-]?key|api[_-]?token|access[_-]?token|auth[_-]?token|client[_-]?secret|password|passwd)[[:space:]]*[:=][[:space:]]*["'"'"'][^"'"'"']{6,}["'"'"']|(OPENAI|ANTHROPIC|GEMINI|OPENROUTER)[_A-Z]*KEY[[:space:]]*=[[:space:]]*[^[:space:]#]{6,}'

# grep -rInE: rekursif, nomor baris, tanpa binary. --exclude-dir agar tidak
# masuk node_modules. Pola "sk-" generik sengaja panjang (16+) supaya
# singkatan biasa tidak kena.
if grep -rInE --exclude-dir=node_modules --exclude-dir=.git "$PATTERN" $DIRS; then
  echo "SECRET SCAN: DITEMUKAN pola di atas — PERBAIKI sebelum lanjut."
  exit 1
else
  echo "SECRET SCAN: BERSIH — tidak ada secret yang cocok pola di $DIRS."
  exit 0
fi
