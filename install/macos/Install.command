#!/bin/bash
# Motion Agent installer for macOS. Installs for the current user only.
#   --yes   agree to PlayerDebugMode without asking (for a copy without a signature)
set -euo pipefail
ID="com.motionagent.panel"
HERE="$(cd "$(dirname "$0")" && pwd)"
SRC="$HERE/$ID"
ROOT="$HOME/Library/Application Support/Adobe/CEP/extensions"
DATA="$HOME/Library/Application Support/Motion Agent"
DEST="$ROOT/$ID"
ours() { [ -f "$1/CSXS/manifest.xml" ] && grep -q "ExtensionBundleId=\"$ID\"" "$1/CSXS/manifest.xml"; }
stop() { echo; echo "$1"; exit 1; }

ours "$SRC" || stop "The package is incomplete. Extract the whole zip file first, then open Install.command."
SIGNED=0; [ -f "$SRC/META-INF/signatures.xml" ] && SIGNED=1
if [ "$SIGNED" = 0 ] && [ "${1:-}" != "--yes" ]; then
  echo "This is a test copy without a digital signature."
  echo "After Effects opens it only when Adobe's PlayerDebugMode setting is on."
  echo "The setting applies to every Adobe panel of this user. Uninstalling puts it back."
  read -r -p "Turn it on and install? (y/n) " A; [ "$A" = y ] || [ "$A" = Y ] || exit 2
fi
mkdir -p "$ROOT" "$DATA"
BACKUP=""
if [ -e "$DEST" ]; then
  ours "$DEST" || stop "$DEST holds something else. Nothing was changed."
  BACKUP="$DEST.previous-$(date +%Y%m%d%H%M%S)"; mv "$DEST" "$BACKUP"
fi
if ! cp -R "$SRC" "$DEST"; then rm -rf "$DEST"; [ -n "$BACKUP" ] && mv "$BACKUP" "$DEST"; stop "The files could not be copied. The previous version is still in place."; fi
xattr -dr com.apple.quarantine "$DEST" 2>/dev/null || true
OLD="$ROOT/MotionAgent"; if [ ! -L "$OLD" ] && ours "$OLD"; then rm -rf "$OLD"; fi
touch "$DATA/debug-mode-set"
if [ "$SIGNED" = 0 ]; then
  for V in 9 10 11 12; do
    if [ "$(defaults read "com.adobe.CSXS.$V" PlayerDebugMode 2>/dev/null || true)" != 1 ]; then
      defaults write "com.adobe.CSXS.$V" PlayerDebugMode 1
      grep -qx "$V" "$DATA/debug-mode-set" || echo "$V" >> "$DATA/debug-mode-set"
    fi
  done
fi
[ -n "$BACKUP" ] && rm -rf "$BACKUP"
echo; echo "Motion Agent is installed. Restart After Effects, then open Window > Extensions > Motion Agent."
