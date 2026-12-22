#!/bin/bash
# Removes Motion Agent for the current user. Conversations and presets stay unless --data is given or you say yes.
set -euo pipefail
ID="com.motionagent.panel"
DEST="$HOME/Library/Application Support/Adobe/CEP/extensions/$ID"
DATA="$HOME/Library/Application Support/Motion Agent"
MODE="${1:-ask}"; REMOVE=n
if [ "$MODE" = ask ]; then
  read -r -p "Remove Motion Agent? Your After Effects projects are not touched. (y/n) " A; [ "$A" = y ] || [ "$A" = Y ] || exit 2
  read -r -p "Also delete saved chats, presets and the API key? This cannot be undone. (y/n) " REMOVE
elif [ "$MODE" = --data ]; then REMOVE=y; fi
if [ -e "$DEST" ]; then
  grep -q "ExtensionBundleId=\"$ID\"" "$DEST/CSXS/manifest.xml" || { echo "$DEST is not Motion Agent. Nothing was removed."; exit 1; }
  rm -rf "$DEST"
fi
if [ -f "$DATA/debug-mode-set" ]; then
  while read -r V; do case "$V" in 9|1[0-9]) defaults delete "com.adobe.CSXS.$V" PlayerDebugMode 2>/dev/null || true;; esac; done < "$DATA/debug-mode-set"
  rm -f "$DATA/debug-mode-set"
fi
if [ "$REMOVE" = y ] || [ "$REMOVE" = Y ]; then
  for N in conversations secrets.json favorites.json recents.json presets.json prompts.json license.json errors.log errors.log.old; do rm -rf "${DATA:?}/$N"; done
  while security delete-generic-password -s "$ID" >/dev/null 2>&1; do :; done
fi
rmdir "$DATA" 2>/dev/null || true
echo "Motion Agent was removed."
