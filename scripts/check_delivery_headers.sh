#!/usr/bin/env bash
set -euo pipefail

command -v docker >/dev/null 2>&1 || { echo "Docker is required for the local delivery check" >&2; exit 2; }
command -v curl >/dev/null 2>&1 || { echo "curl is required for the local delivery check" >&2; exit 2; }
command -v python3 >/dev/null 2>&1 || { echo "Python 3 is required for the local delivery check" >&2; exit 2; }

image="fastfeed-delivery-check:${GITHUB_SHA:-local}"
container="fastfeed-delivery-check-${GITHUB_RUN_ID:-local}-${GITHUB_RUN_ATTEMPT:-1}"
fixtures="$(mktemp -d)"
cleanup() {
  docker rm -f "$container" >/dev/null 2>&1 || true
  rm -rf "$fixtures"
}
trap cleanup EXIT

docker build -t "$image" .
docker run --detach --name "$container" --publish 127.0.0.1::80 "$image" >/dev/null

python3 - "$fixtures/opaque.bin" <<'PY'
from pathlib import Path
import sys
Path(sys.argv[1]).write_bytes(bytes(range(256)) * 8)
PY
# Astro may inline all small CSS files, so the static fixture directory is not guaranteed
# to exist even though the runtime image correctly serves the generated HTML.
docker exec "$container" mkdir -p /usr/share/nginx/html/_astro
for extension in webp avif woff2; do
  docker cp "$fixtures/opaque.bin" "$container:/usr/share/nginx/html/_astro/opaque.$extension" >/dev/null
done

port="$(docker port "$container" 80/tcp | awk -F: 'END {print $NF}')"
test -n "$port"
base="http://127.0.0.1:$port"
ready=0
for _ in $(seq 1 30); do
  if curl --silent --fail "$base/" >/dev/null; then
    ready=1
    break
  fi
  sleep 1
done
if [ "$ready" -ne 1 ]; then
  docker logs "$container" >&2
  echo "Nginx did not become ready" >&2
  exit 1
fi

python3 scripts/verify_delivery_headers.py "$base"
