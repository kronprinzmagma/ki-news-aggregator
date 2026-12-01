#!/bin/zsh
# Installiert den morgendlichen Auslöser als launchd-Agent des angemeldeten Benutzers.
# Entfernen: launchctl bootout gui/$(id -u)/ch.kinews.daily-trigger && rm ~/Library/LaunchAgents/ch.kinews.daily-trigger.plist
# Nach Änderungen an trigger-daily.sh erneut ausführen.
set -eu
REPO_DIR=$(cd "$(dirname "$0")/../.." && pwd)
TARGET="$HOME/Library/LaunchAgents/ch.kinews.daily-trigger.plist"
# Skript ausserhalb des Repos ablegen: so läuft es unabhängig vom ausgecheckten Branch.
INSTALL_DIR="$HOME/Library/Application Support/ki-news"
mkdir -p "$INSTALL_DIR"
cp "$REPO_DIR/scripts/mac/trigger-daily.sh" "$INSTALL_DIR/trigger-daily.sh"
chmod +x "$INSTALL_DIR/trigger-daily.sh"
sed -e "s|__SCRIPT__|$INSTALL_DIR/trigger-daily.sh|g" -e "s|__HOME__|$HOME|g" "$REPO_DIR/scripts/mac/ch.kinews.daily-trigger.plist" > "$TARGET"
plutil -lint "$TARGET"
launchctl bootout "gui/$(id -u)/ch.kinews.daily-trigger" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$TARGET"
echo "Installiert: $TARGET (täglich 06:00, Log ~/Library/Logs/ki-news-daily-trigger.log)"
