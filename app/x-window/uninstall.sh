#!/bin/sh
# Removes the X window. Its login and extension stay unless you pass --purge.
set -eu
data="$HOME/snap/chromium/common/x-window"
rm -f "$HOME/.local/bin/x-window" "$HOME/.local/share/applications/x-window.desktop" \
  "$HOME/.local/share/icons/hicolor/scalable/apps/x-window.svg"
if [ "${1:-}" = --purge ]; then
  rm -rf "$data"
  echo "Removed, including the X login."
else
  echo "Removed. The X login is still in $data; run with --purge to delete it."
fi
