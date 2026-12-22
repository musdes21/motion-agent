#!/bin/bash
# Motion Agent installer for macOS: copies the panel and allows unsigned panels (PlayerDebugMode).
# Run:  bash install/install-mac.sh
set -e
SRC="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$HOME/Library/Application Support/Adobe/CEP/extensions/MotionAgent"

echo "Installing Motion Agent to $DEST"
rm -rf "$DEST"
mkdir -p "$DEST"
for item in CSXS css js jsx node prompts skills index.html .debug; do
  [ -e "$SRC/$item" ] && cp -R "$SRC/$item" "$DEST/"
done

for v in 9 10 11 12; do
  defaults write "com.adobe.CSXS.$v" PlayerDebugMode 1
done

echo
echo "Done. Restart After Effects, then open Window > Extensions > Motion Agent."
echo "The panel uses Claude Code: if you have not signed in yet, run 'claude' once in Terminal and type /login."
