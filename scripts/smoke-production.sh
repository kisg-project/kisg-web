#!/usr/bin/env bash
set -uo pipefail

base="${1:?alamat dasar wajib diisi}"
shift
headers=(-H "User-Agent: kis-smoke-check")
if [ -n "${BYPASS:-}" ]; then
  headers+=(-H "x-vercel-protection-bypass: $BYPASS")
fi

failed=0
for path in "$@"; do
  code=""
  for attempt in 1 2 3; do
    code="$(curl -sS -L -o /dev/null -w '%{http_code}' --max-time 30 "${headers[@]}" "$base$path" || echo 000)"
    [ "$code" = "200" ] && break
    sleep $((attempt * 5))
  done
  if [ "$code" = "200" ]; then
    echo "OK    $base$path"
  else
    echo "::error::$base$path membalas $code"
    failed=1
  fi
done
exit "$failed"
