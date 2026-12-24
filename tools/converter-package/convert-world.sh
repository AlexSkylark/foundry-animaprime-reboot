#!/bin/sh
# Usage: sh convert-world.sh "<folder of the old world>"
cd "$(dirname "$0")" || exit 1
if [ -z "$1" ]; then
  echo "Usage / Uso: sh convert-world.sh \"<folder of the old world>\". See README.md / LEIAME.md."
  exit 1
fi
MAC="/Applications/Foundry Virtual Tabletop.app/Contents/MacOS/Foundry Virtual Tabletop"
if [ -n "$FOUNDRY_PROGRAM" ]; then
  RUNNER="$FOUNDRY_PROGRAM"
elif [ -x "$MAC" ]; then
  RUNNER="$MAC"
elif command -v node >/dev/null 2>&1; then
  RUNNER=node
else
  echo "Neither Foundry nor Node was found. Set FOUNDRY_PROGRAM to Foundry's program file. See README.md."
  echo "Nem o Foundry nem o Node foram encontrados. Veja LEIAME.md."
  exit 1
fi
ELECTRON_RUN_AS_NODE=1 "$RUNNER" program/tools/convert-world/index.mjs "$1" "converted/$(basename "$1")"
