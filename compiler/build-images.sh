#!/usr/bin/env bash
set -euo pipefail
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

for lang in java python csharp; do
  echo "Building mock-runner-$lang..."
  cp "$SCRIPT_DIR/runner.py" "$SCRIPT_DIR/$lang/runner.py"
  docker build -t "mock-runner-$lang:latest" "$SCRIPT_DIR/$lang"
  rm -f "$SCRIPT_DIR/$lang/runner.py"
done
echo "All 3 compiler images built."
