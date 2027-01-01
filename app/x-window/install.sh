#!/bin/sh
# Installs or updates the X window for the current user. The login is kept.
set -eu
here=$(cd "$(dirname "$0")" && pwd)
[ -x /snap/bin/chromium ] || { echo "The Chromium snap is needed: sudo snap install chromium" >&2; exit 1; }

mkdir -p "$HOME/snap/chromium/common/x-window" "$HOME/.local/bin" "$HOME/.local/share/applications" "$HOME/.local/share/icons/hicolor/scalable/apps"
install -m 755 "$here/x-window" "$HOME/.local/bin/x-window"
install -m 644 "$here/icon.svg" "$HOME/.local/share/icons/hicolor/scalable/apps/x-window.svg"
home=$(printf %s "$HOME" | sed 's/[&|\\]/\\&/g')
sed "s|@HOME@|$home|g" "$here/x-window.desktop" > "$HOME/.local/share/applications/x-window.desktop"
update-desktop-database "$HOME/.local/share/applications" 2>/dev/null || true
echo "Installed. Run ~/.local/bin/x-window --store to add Control Panel for Twitter, then open \"X Window\" from the app grid."
