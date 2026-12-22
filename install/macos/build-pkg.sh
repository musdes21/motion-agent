#!/bin/bash
# Makes a .pkg on a Mac from the built panel. Needs Xcode command line tools. NOT TESTED YET: it was written on Windows.
#   npm run build && bash install/macos/build-pkg.sh ["Developer ID Installer: Name (TEAMID)"]
# Use it only with a signed panel (META-INF/signatures.xml): a pkg cannot turn on PlayerDebugMode for the user.
set -euo pipefail
cd "$(dirname "$0")/../.."
VERSION="$(node -p 'require("./package.json").version')"; SRC="release/com.motionagent.panel"
[ -f "$SRC/META-INF/signatures.xml" ] || { echo "Sign the panel first (see RELEASE_CHECKLIST.md)."; exit 1; }
OUT="release/MotionAgent-$VERSION.pkg"
pkgbuild --root "$SRC" --identifier com.motionagent.panel --version "$VERSION" --install-location "/Library/Application Support/Adobe/CEP/extensions/com.motionagent.panel" "$OUT.unsigned"
if [ -n "${1:-}" ]; then productsign --sign "$1" "$OUT.unsigned" "$OUT" && rm "$OUT.unsigned"; echo "Now notarize: xcrun notarytool submit $OUT --wait --keychain-profile <profile> && xcrun stapler staple $OUT"; else mv "$OUT.unsigned" "$OUT"; echo "This pkg is not signed."; fi
