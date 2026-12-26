#!/usr/bin/env bash
# Usage, from the repository root: bash slices/import/smoke/import-task.sh <dataset> [--online]
set -euo pipefail
dataset=${1:?dataset, for example tatoeba}
online_flag=""
if [ "${2:-}" = "--online" ]; then
  online_flag="--online"
elif [ $# -gt 1 ]; then
  echo "usage: import-task.sh <dataset> [--online]" >&2
  exit 2
fi
image=${IMAGE:-ibbun-worker-lambda}
[ -n "${SKIP_BUILD:-}" ] || docker build -q -f docker/worker-lambda/Dockerfile -t "$image" . >/dev/null
MSYS_NO_PATHCONV=1 docker run --rm --cpus "${CPUS:-2}" --memory "${MEMORY:-4g}" --add-host host.docker.internal:host-gateway \
  --entrypoint node \
  -e DATABASE_URL="${DATABASE_URL:?}" -e SUDACHI_URL="${SUDACHI_URL:-http://host.docker.internal:8000}" \
  -e IMPORT_RAW_DIR=/tmp/import-raw -e IMPORT_DATASET="$dataset" -e IMPORT_RELEASE="${IMPORT_RELEASE:-false}" \
  "$image" slices/import/server/import-task.ts ${online_flag}
