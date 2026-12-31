#!/usr/bin/env bash
set -euo pipefail

# One-line installer for dsh-uncensored (macOS / Linux)
# Example:
#   curl -fsSL https://raw.githubusercontent.com/losbancos/dsh-uncensored/main/install.sh | bash -s -- --only-3-modes --english-ui

PROFILE="desktop"
ONLY_3_MODES=0
ENGLISH_UI=0
WITH_PURGE=0
WITH_INJECT=0
RESTORE=0
RELEASE_URL="https://github.com/losbancos/dsh-uncensored/releases/latest/download/dsh-uncensored.tgz"

while [[ $# -gt 0 ]]; do
  case "$1" in
    --profile)      PROFILE="${2:-desktop}"; shift 2 ;;
    --only-3-modes) ONLY_3_MODES=1; shift ;;
    --english-ui)   ENGLISH_UI=1; shift ;;
    --with-purge)   WITH_PURGE=1; shift ;;
    --with-inject)  WITH_INJECT=1; shift ;;
    --restore)      RESTORE=1; shift ;;
    --url)          RELEASE_URL="${2}"; shift 2 ;;
    *) echo "Unknown option: $1" >&2; exit 1 ;;
  esac
done

command -v dsh >/dev/null 2>&1 || { echo "ERROR: 'dsh' CLI not found in PATH." >&2; exit 1; }
command -v node >/dev/null 2>&1 || { echo "ERROR: 'node' (>= 22.5) not found in PATH." >&2; exit 1; }

DSH_HOME_DIR="${DSH_HOME:-$HOME/.dsh}"
CLI_JS="$DSH_HOME_DIR/profiles/$PROFILE/node_modules/dsh-uncensored/bin/dsh-uncensored.js"

if [[ "$RESTORE" -eq 1 ]]; then
  if [[ -f "$CLI_JS" ]]; then
    node "$CLI_JS" --restore --profile "$PROFILE"
  else
    echo "dsh-uncensored is not installed in profile '$PROFILE'."
  fi
  exit 0
fi

echo "==> Installing dsh-uncensored into DSH profile '$PROFILE'..."
dsh plugin --profile "$PROFILE" add "$RELEASE_URL"

if [[ "$WITH_PURGE" -eq 1 ]]; then
  echo "==> Installing companion dsh-purge-community..."
  dsh plugin --profile "$PROFILE" add https://github.com/kingcharleslzy-ai/dsh-purge/releases/latest/download/dsh-purge-community.tgz
fi

if [[ "$WITH_INJECT" -eq 1 ]]; then
  echo "==> Installing companion dsh-inject..."
  dsh plugin --profile "$PROFILE" add https://github.com/john-walks-slow/dsh-inject/releases/latest/download/dsh-inject.tgz
fi

ARGS=(--profile "$PROFILE")
[[ "$ONLY_3_MODES" -eq 1 ]] && ARGS+=(--only-3-modes)
[[ "$ENGLISH_UI" -eq 1 ]] && ARGS+=(--english-ui)
[[ "$ONLY_3_MODES" -eq 0 && "$ENGLISH_UI" -eq 0 ]] && ARGS+=(--status)

node "$CLI_JS" "${ARGS[@]}"
echo ""
echo "Done! Restart DeepSeek Harness (Quit tray/Cmd+Q or restart 'dsh web') to apply."
