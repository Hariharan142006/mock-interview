#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="$ROOT_DIR/backend/.env"
BASE_CFG="$ROOT_DIR/livekit/livekit.yaml"

API_KEY="devkey"
API_SECRET="secret_dev_livekit_key_minimum_32_chars"

if [[ -f "$ENV_FILE" ]]; then
  while IFS='=' read -r k v; do
    case "$k" in
      LIVEKIT_API_KEY) API_KEY="${v//\"/}" ;;
      LIVEKIT_API_SECRET) API_SECRET="${v//\"/}" ;;
    esac
  done < <(grep -E '^(LIVEKIT_API_KEY|LIVEKIT_API_SECRET)=' "$ENV_FILE" || true)
fi

export LIVEKIT_KEYS="${API_KEY}: ${API_SECRET}"

if command -v livekit-server >/dev/null 2>&1; then
  echo "Starting open-source LiveKit Server (native binary) on ws://localhost:7880..."
  exec livekit-server --config "$BASE_CFG"
elif command -v docker >/dev/null 2>&1; then
  echo "Starting open-source LiveKit Server via Docker Compose on ws://localhost:7880..."
  exec docker compose -f "$ROOT_DIR/livekit/docker-compose.yml" --env-file "$ENV_FILE" up
else
  echo "Install open-source livekit-server (Apache-2.0, \$0) or Docker to run self-hosted LiveKit." >&2
  exit 1
fi
