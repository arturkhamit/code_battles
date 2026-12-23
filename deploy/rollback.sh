#!/usr/bin/env bash
# Back to a built tag: deploy/rollback.sh [TAG]   (default: the one in .last_good_tag)
# Only the containers go back. Migrations are not undone: if the new version changed the
# schema in a way the old code cannot read, restore a dump too (make restore file=...).
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."

TAG=${1:-$(cat .last_good_tag 2>/dev/null || true)}
[ -n "$TAG" ] || { echo "no TAG given and no .last_good_tag" >&2; exit 1; }
export TAG
export COMPOSE_FILE=compose.yaml:deploy/compose.prod.yaml

# Tags deployed before the sandbox images had a TAG used :1 (no build writes :1 any more)
for image in sandbox-python sandbox-cpp; do
    if ! docker image inspect "code-battles-$image:$TAG" > /dev/null 2>&1 \
        && docker image inspect "code-battles-$image:1" > /dev/null 2>&1; then
        docker tag "code-battles-$image:1" "code-battles-$image:$TAG"
    fi
done

for image in django fastapi runner web sandbox-python sandbox-cpp; do
    docker image inspect "code-battles-$image:$TAG" > /dev/null \
        || { echo "image code-battles-$image:$TAG does not exist (docker images 'code-battles-*')" >&2; exit 1; }
done

echo "== rolling back to $TAG"
docker compose up -d --wait --no-build --remove-orphans

port=$(grep -E '^CODE_BATTLES_PORT=' .env | tail -n 1 | cut -d= -f2- || true)
port=${port:-8010}
for path in /health /ready; do
    curl -fsS --retry 10 --retry-delay 3 --retry-connrefused "http://127.0.0.1:$port$path" > /dev/null
    echo "smoke $path ok"
done
docker compose exec -T runner python -c "import urllib.request as u; u.urlopen('http://127.0.0.1:8000/ready', timeout=5)"
echo "smoke runner /ready ok"
echo "== rollback ok: $TAG"
