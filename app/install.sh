#!/bin/sh
# Installs or updates the app for the current user. The LinkedIn login is kept.
set -eu
root=$(cd "$(dirname "$0")/.." && pwd)
data="$HOME/snap/chromium/common/calm-feed"
[ -x /snap/bin/chromium ] || { echo "The Chromium snap is needed: sudo snap install chromium" >&2; exit 1; }

rm -rf "$data/extension"
mkdir -p "$data/extension" "$HOME/.local/bin" "$HOME/.local/share/applications" "$HOME/.local/share/icons/hicolor/scalable/apps"
cp -r "$root/manifest.json" "$root/popup.html" "$root/popup.js" "$root/popup.css" "$root/src" "$root/icons" \
  "$root/LICENSE" "$root/THIRD_PARTY_NOTICES.md" "$data/extension/"
install -m 755 "$root/app/calm-feed" "$HOME/.local/bin/calm-feed"
install -m 644 "$root/app/icon.svg" "$HOME/.local/share/icons/hicolor/scalable/apps/calm-feed.svg"
home=$(printf %s "$HOME" | sed 's/[&|\\]/\\&/g')
# The launcher names the icon file directly: GNOME's dock may not notice a new icon until the next login.
sed "s|@HOME@|$home|g" "$root/app/calm-feed.desktop" > "$HOME/.local/share/applications/calm-feed.desktop"
update-desktop-database "$HOME/.local/share/applications" 2>/dev/null || true
echo "Installed. Open \"Calm Feed\" from the app grid, or run ~/.local/bin/calm-feed. If it was open, quit it first: closing one of several windows is not enough."
