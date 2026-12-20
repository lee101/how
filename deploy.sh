#!/usr/bin/env bash
# Production deploy for the How.nz blog, served at https://lee.how.nz
# (the how.nz apex is a separate app, hownz-go).
#
# nginx on prod-5090 serves lee.how.nz straight from $REMOTE_DIR, which is the
# public/ dir of the repo checkout on that box. We build locally, test, then rsync.
# The previous public/ is kept in $BACKUP_DIR for instant rollback:
#   ./deploy.sh rollback
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOST="${DEPLOY_HOST:-prod-5090}"
REMOTE_DIR="${DEPLOY_DIR:-/nvme0n1-disk/code/how/public}"
BACKUP_DIR="${DEPLOY_BACKUP_DIR:-/nvme0n1-disk/tmp/how-public-prev}"
SITE="https://lee.how.nz"
SSH=(ssh -o BatchMode=yes -o ControlPath=none "$HOST")

cd "$ROOT_DIR"

if [[ "${1:-}" == "rollback" ]]; then
  echo "Rolling back $HOST:$REMOTE_DIR from $BACKUP_DIR"
  "${SSH[@]}" "test -d '$BACKUP_DIR' && rsync -a --delete '$BACKUP_DIR/' '$REMOTE_DIR/'"
  curl -fsS -o /dev/null -w "rollback: $SITE/ %{http_code}\n" "$SITE/"
  exit 0
fi

echo "== 1/4 build + test"
[ -d node_modules ] || bun install
npm run clean
npm test

echo "== 2/4 backup current prod public/"
"${SSH[@]}" "mkdir -p '$BACKUP_DIR' && rsync -a --delete '$REMOTE_DIR/' '$BACKUP_DIR/'"

echo "== 3/4 rsync public/ -> $HOST:$REMOTE_DIR"
rsync -az --delete --checksum -e "ssh -o BatchMode=yes -o ControlPath=none" public/ "$HOST:$REMOTE_DIR/"

echo "== 4/4 verify $SITE"
fail=0
for p in / /tools/ /tools/cuda-compute-capability/ /tools/llm-vram-calculator/ /tools/llm-vram-calculator/vram.js /sitemap.xml /robots.txt /tags/; do
  code=$(curl -s -o /dev/null -w "%{http_code}" "$SITE$p?v=$(date +%s)")
  echo "$code $SITE$p"
  [[ "$code" == 200 ]] || fail=1
done
if [[ $fail == 1 ]]; then
  echo "Verification failed, rolling back"
  "$0" rollback
  exit 1
fi
echo "Deployment complete."
