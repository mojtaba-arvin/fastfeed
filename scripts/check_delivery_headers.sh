#!/usr/bin/env sh
set -eu

BASE_URL=${1:-http://127.0.0.1:8080}
TMP_HEADERS=$(mktemp)
TMP_BODY=$(mktemp)
trap 'rm -f "$TMP_HEADERS" "$TMP_BODY"' EXIT

curl --fail --silent --show-error \
  --header 'Accept-Encoding: gzip' \
  --dump-header "$TMP_HEADERS" \
  "$BASE_URL/" \
  --output "$TMP_BODY"

grep -Eiq '^content-encoding:[[:space:]]*gzip' "$TMP_HEADERS"
grep -Eiq '^vary:.*accept-encoding' "$TMP_HEADERS"
test -s "$TMP_BODY"

printf '%s\\n' "Verified gzip Content-Encoding and Vary: Accept-Encoding for $BASE_URL/"
