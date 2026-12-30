#!/usr/bin/env bash
# From the repository root: runs the worker's zip in AWS's Lambda image against a real database, queue and Sudachi, with the models stubbed.
set -euo pipefail
net=ibbun-worker-smoke
build=$(mktemp -d)
cleanup() { docker rm -f smoke-pg smoke-mq smoke-sudachi smoke-models smoke-lambda >/dev/null 2>&1 || true; docker network rm $net >/dev/null 2>&1 || true; rm -rf "$build"; }
trap cleanup EXIT

pnpm -s stack:build:worker >/dev/null
cp -r apps/worker/dist/lambda/. "$build"
# why: the zip carries arm64 packages, and this machine may be x64
(cd "$build" && rm -rf node_modules && npm install --omit=dev --no-package-lock --os=linux --cpu="$(node -p process.arch)" --libc=glibc >/dev/null 2>&1)
chmod -R a+rX "$build"

docker build -q -t ibbun-sudachi docker/sudachi >/dev/null
docker network create $net >/dev/null
docker run -d --name smoke-pg --network $net -p 5757:5432 -e POSTGRES_USER=ibbun -e POSTGRES_PASSWORD=ibbun -e POSTGRES_DB=ibbun postgres:17 >/dev/null
root=$(pwd -W 2>/dev/null || pwd)
MSYS_NO_PATHCONV=1 docker run -d --name smoke-mq --network $net -p 9757:9324 -v "$root/docker/elasticmq/elasticmq.conf:/opt/elasticmq.conf:ro" softwaremill/elasticmq-native:1.6.14 >/dev/null
MSYS_NO_PATHCONV=1 docker run -d --name smoke-models --network $net -v "$root/apps/worker/smoke/models-stub.mjs:/stub.mjs:ro" node:24-alpine node /stub.mjs >/dev/null
docker run -d --name smoke-sudachi --network $net ibbun-sudachi >/dev/null
until docker exec smoke-pg pg_isready -U ibbun >/dev/null 2>&1; do sleep 1; done
sleep 2

export DATABASE_URL=postgres://ibbun:ibbun@localhost:5757/ibbun
pnpm -s db:migrate
pnpm -s --filter @ibbun/content-graph seed:fixture

docker run -d --name smoke-lambda --network $net -p 9758:8080 -v "$build:/var/task:ro" \
  -e NODE_ENV=production -e SHOWCASE=1 -e DATABASE_POOL_MAX=2 -e DAILY_TOKEN_BUDGET=200000 \
  -e DATABASE_URL=postgres://ibbun:ibbun@smoke-pg:5432/ibbun \
  -e JOBS_QUEUE_URL=http://smoke-mq:9324/000000000000/ibbun-jobs -e SUDACHI_URL=http://smoke-sudachi:8000 \
  -e LLM_PROVIDER=ollama -e OLLAMA_HOST=http://smoke-models:9759 \
  -e LLM_GENERATOR_MODEL=moonshotai.kimi-k2.5 -e LLM_REVIEWER_MODEL=deepseek.v3.2 \
  public.ecr.aws/lambda/nodejs:24 app/index.handler >/dev/null

QUEUE_URL=http://localhost:9757/000000000000/ibbun-jobs LAMBDA_URL=http://localhost:9758 \
  node apps/worker/smoke/smoke.ts && docker logs smoke-models || { docker logs --tail 40 smoke-lambda; exit 1; }
