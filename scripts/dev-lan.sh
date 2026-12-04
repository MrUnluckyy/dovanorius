#!/usr/bin/env bash
# Dev server reachable from phones on the same Wi-Fi (game nights: TV + phones).
# The TV's join QR points at this Mac's LAN address instead of localhost.
set -euo pipefail
IP="$(ipconfig getifaddr en0 2>/dev/null || ipconfig getifaddr en1 2>/dev/null || hostname -I | awk '{print $1}')"
PORT="${PORT:-3001}"
export NEXT_PUBLIC_PARTY_JOIN_ORIGIN="http://$IP:$PORT"
echo "📱 Phones: $NEXT_PUBLIC_PARTY_JOIN_ORIGIN   📺 TV: http://localhost:$PORT"
exec next dev --turbopack -p "$PORT" -H 0.0.0.0
