#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

PORT="${1:-8000}"
URL="http://localhost:${PORT}"

echo "===================================================="
echo "  Legends of Your Past Life - Local Preview Server"
echo "  URL: ${URL}"
echo "  Press Ctrl+C to stop the server."
echo "===================================================="

if command -v open >/dev/null 2>&1; then
  (sleep 1 && open "${URL}") &
elif command -v xdg-open >/dev/null 2>&1; then
  (sleep 1 && xdg-open "${URL}") &
fi

if command -v python3 >/dev/null 2>&1; then
  exec python3 -m http.server "${PORT}"
elif command -v python >/dev/null 2>&1; then
  exec python -m http.server "${PORT}"
elif command -v php >/dev/null 2>&1; then
  exec php -S "localhost:${PORT}"
elif command -v npx >/dev/null 2>&1; then
  exec npx --yes serve -l "${PORT}"
else
  echo "Error: Please install Python 3, PHP, or Node.js to run a local static server." >&2
  exit 1
fi
