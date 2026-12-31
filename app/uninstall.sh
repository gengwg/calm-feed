#!/bin/sh
# Removes the app. Its login and settings stay unless you pass --purge.
set -eu
data="$HOME/snap/chromium/common/calm-feed"
rm -rf "$data/extension"
rm -f "$HOME/.local/bin/calm-feed" "$HOME/.local/share/applications/calm-feed.desktop" \
  "$HOME/.local/share/icons/hicolor/scalable/apps/calm-feed.svg"
if [ "${1:-}" = --purge ]; then
  rm -rf "$data"
  echo "Removed, including the LinkedIn login."
else
  echo "Removed. The LinkedIn login is still in $data; run with --purge to delete it."
fi
