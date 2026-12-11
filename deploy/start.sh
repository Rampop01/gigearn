#!/usr/bin/env bash
# Boots the hosted container: the Fiber hub (fnn) first, then the app (server.mjs).
# The disk is wiped on every restart, so the hub's keys come from secret env vars each boot:
#   HUB_CKB_KEY                hub's testnet CKB key, hex (its on-chain wallet)
#   HUB_NODE_SK                hub's node identity, 32 bytes as base64 (fixes the peer ID)
#   FIBER_SECRET_KEY_PASSWORD  fnn encrypts both key files with this on first start
# If either process stops, the container exits and the platform restarts it.
set -euo pipefail

: "${HUB_CKB_KEY:?HUB_CKB_KEY is not set}"
: "${HUB_NODE_SK:?HUB_NODE_SK is not set}"
: "${FIBER_SECRET_KEY_PASSWORD:?FIBER_SECRET_KEY_PASSWORD is not set}"

HUB=/app/hub-data
mkdir -p "$HUB/ckb" "$HUB/fiber"
umask 077
if [ ! -f "$HUB/ckb/key" ]; then
  printf '%s' "${HUB_CKB_KEY#0x}" > "$HUB/ckb/key"
  printf '%s' "$HUB_NODE_SK" | base64 -d > "$HUB/fiber/sk"
fi
cp /app/deploy/hub-config.yml "$HUB/config.yml"

RUST_LOG="${RUST_LOG:-info}" fnn -c "$HUB/config.yml" -d "$HUB" &
FNN=$!

# wait for the hub's RPC before taking requests
for _ in $(seq 1 60); do
  if curl -fsS -m 2 -o /dev/null -H 'content-type: application/json' \
    -d '{"jsonrpc":"2.0","id":1,"method":"node_info","params":[]}' http://127.0.0.1:8227; then
    break
  fi
  sleep 1
done

node server.mjs &
APP=$!

wait -n "$FNN" "$APP"
echo "a process stopped; exiting so the container restarts" >&2
exit 1
