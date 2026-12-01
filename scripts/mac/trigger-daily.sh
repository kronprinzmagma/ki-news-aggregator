#!/bin/zsh
# Löst das KI Daily früh morgens aus (launchd, siehe ch.kinews.daily-trigger.plist).
# Grund: GitHub startet den Zeitplan von daily-news.yml 7–12 h zu spät.
# Läuft heute schon ein Daily oder ist es fertig, passiert nichts. Schläft der
# Mac zur geplanten Zeit, holt launchd den Lauf beim Aufwachen nach.
set -u
REPO="kronprinzmagma/ki-news-aggregator"
GH="${GH_BIN:-/opt/homebrew/bin/gh}"
export PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin"

log() { print -r -- "$(date '+%Y-%m-%d %H:%M:%S') $*"; }

# Nach dem Aufwachen ist das Netz oft noch nicht da: bis zu 10 Versuche.
for attempt in {1..10}; do
  if "$GH" api -X GET "repos/$REPO" --silent >/dev/null 2>&1; then break; fi
  [ "$attempt" -eq 10 ] && { log "GitHub nicht erreichbar – abgebrochen."; exit 1; }
  sleep 30
done

TODAY=$(date -u +%Y-%m-%d)
ACTIVE=$("$GH" run list --repo "$REPO" --workflow daily-news.yml --created "$TODAY" \
  --json status,conclusion --limit 20 \
  --jq '[.[] | select((.status == "completed" and .conclusion == "success") or .status == "in_progress" or .status == "queued")] | length')

if [ "${ACTIVE:-0}" -gt 0 ]; then
  log "Daily für $TODAY läuft schon oder ist fertig – nichts zu tun."
  exit 0
fi

if [ -n "${DRY_RUN:-}" ]; then
  log "DRY_RUN: würde das Daily für $TODAY jetzt auslösen."
  exit 0
fi

if "$GH" workflow run daily-news.yml --repo "$REPO"; then
  log "Daily für $TODAY ausgelöst."
else
  log "Auslösen fehlgeschlagen."
  exit 1
fi
