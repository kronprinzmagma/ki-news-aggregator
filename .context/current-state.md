
## Aktueller redaktioneller Massstab – 2026-10-08

Nicht-technischer Produktleser: höchstens fünf persönlich relevante Daily-Nachrichten; normalerweise je 150–220 Wörter (maximal 300), mit Hintergrund, nachvollziehbarer Bedeutung und praktischem Hinweis. Die Nachricht muss ohne Nachlesen der Originalquelle verständlich sein; keine Pflichtübung und kein Auffüllen dünner Quellen. `lib/editorial.js` prüft Auswahl, Textstruktur und vollständige Review-Abdeckung. Review anhand des Originaltexts mit Quellentreue, erneut nach Rewrite; ungültige/abgeschnittene Antworten stoppen Publikation. Technische Plugin-/Infrastrukturmeldungen allein sind kein Topthema; Cluster-Bonus entfällt. Weekly: drei erklärende Themen mit je etwa 150–200 Wörtern, insgesamt etwa 650–800, höchstens 900 Wörter. `scripts/refresh-issue-audio.js` aktualisiert die Vertonung nach Issue-Änderungen. Ältere Aussagen zu Mengenlimit, advisory Review, Entwickler-Projekten und Cluster-Bonus sind überholt.

Der historische Goldstandard mit 38 Nutzerlabels bleibt unverändert. CI nutzt jetzt `evals/pm-baseline.json` mit 16 explizit redaktionellen Kalibrierungsfällen. Offen bleibt eine unabhängige Bestätigung durch neue Nutzerbewertungen. Source-Ausfälle und unzuverlässiger GitHub-Schedule sind durch diese Redaktion-Korrektur nicht behoben.

# Current State

Stand: 2026-12-04

## Abdeckungs-Abgleich (2026-12-04, Roadmap Phase 13 Baustein A)

Neu: `lib/coverage.js`, `scripts/coverage-check.js`, `.github/workflows/coverage-check.yml` (sonntags 09:00 UTC). Vergleicht die Meldungen aus Latent Space AINews und Last Week in AI mit den Artikeln der Woche und nennt je Lücke die Ursache (Quelle / Scoring / Auswahl). Issue «Abdeckung KW xx», Verlauf `assets/coverage.json` → `assets/stats.json` → Stats-Seite. Offen: Bausteine C, B, D, E der Phase 13.

## Produkt-Updates der Anbieter als Quellen (2026-12-01)

- Anlass: Abgleich der Dailys 24.–30.11.: Claude-Produktupdates und Google Workspace MCP/CLI wurden gar nicht gelesen.
- Neu (19 aktive Adapter): `claudeblog`, `openai`, `googleworkspace` (Titel-Filter), `thedecoder`. `parseAtom` liest auch Attribute in einfachen Anführungszeichen. Scoring und Auswahl unverändert; `openai` stand schon in `LAB_QUELLEN` (Vorrang bei Gleichstand), die drei anderen neuen Quellen nicht.
- Lokaler Ingest-Lauf: 117 Artikel, davon neu 23 (claudeblog 2, openai 2, thedecoder 19, googleworkspace 0 im 3-Tage-Fenster), keiner davon truncated.
- Nicht gemessen: Abruf von openai.com aus GitHub Actions, Wirkung auf die Auswahl.
- Lücke bleibt: Release Notes der Claude-Apps (Help Center, kein Feed gefunden; z.B. Computer Use für Team/Enterprise am 20.11.). Platform-Release-Notes und Claude-Code-Changelog haben Feeds, bewusst nicht eingebaut (siehe CLAUDE.md).

## Daily-Qualitätsprüfung 25.–30.11. und Korrekturen (2026-12-01)

- Befund: alle sechs Läufe grün (0.29–0.42 USD/Tag), Texte gut. Menge schwankt (5, 2, 3, 5, 5, 1). Drei am 26.11. von der Review abgelehnte Artikel (Riemann, Multi-Agenten-Training) erschienen am 29.11. doch.
- Neu: Tabelle `quality_rejections` in `lib/store.js`; `deliver.js` legt in den letzten `CROSS_DAY_DEDUP_LOOKBACK` Tagen abgelehnte URLs nicht erneut vor (`deliver.previously_rejected`, laufender Tag ausgenommen).
- Neu: `toSwissSpelling` (ss statt ß) für Aufbereitung, Überblick und Titel; Prüfkasten in Einzahl bei einem Artikel; Schreib- und Review-Prompt sagen, dass der Quelltext technisch auf 8000 Zeichen gekürzt ist und nicht erwähnt wird; `inspectWriteup` erkennt Formulierungen wie «Der Text bricht … ab» und löst eine Überarbeitung aus.
- Tests: `test/daily-quality-fixes.test.js`; `npm test`: 131 Tests. Kein Lauf mit echten API-Aufrufen; erster Beleg ist das nächste Daily.

## Rewrite-Schlaufe behält bestandene Texte (2026-11-25)

- Anlass: «Claude Ship» (Score 5) bestand am 25.11. die erste Review, wurde wegen eines Formfehlers trotzdem neu geschrieben, verlor dabei Quellentreue (3) und fiel weg. Welcher Formfehler, ist nicht protokolliert.
- Neu: `lib/review-loop.js` (nur überarbeitete Texte werden neu geprüft, höchstens zwei Runden, `deliver.rewrite_log`); `limitBold` nimmt überzähliges Fett ohne Modellaufruf zurück. Qualitätsschwellen unverändert. Tests: `test/review-loop.test.js`; `npm test`: 125 Tests.
- Nicht gemessen: kein Lauf mit echten API-Aufrufen; erster Beleg ist das nächste Daily.

## Auswahl auf PO/Builder-Profil (2026-11-25)

- Anlass: Daily vom 24.11. bestand vor allem aus Konsum- und Medienthemen; Nils markierte Tidal und Photoshop als nicht relevant.
- Ursache: Das Profil vom 2026-10-08 schloss Entwickler-News aus und belohnte Vertrauen/Medien; Meldungen ohne KI-Kern erreichten Score 4.
- Neu: `lib/persona.js` als eine Quelle für Scoring, Auswahl, Aufbereitung und Review. Messwerte in `evals/EVALS.md`. Antwortlimit beim Scoring 500 statt 300 Tokens.
- Offen: Ein Neulauf am selben Tag wählt weiterhin neu aus.

## Lesbarkeit der Aufbereitung (2026-11-23)

- Anlass: Seit der strukturierten Ausgabe (#293) kam «Was ist neu» als ein einziger dichter Absatz; Nils wünschte fette Begriffe und mehr Struktur.
- Neu: Kernsatz + 2–4 Stichpunkte `- **Stichwort:** Satz`, 3–6 fette Schlüsselbegriffe pro Artikel (Prompt, Schema-Beschreibung je Block, `normalizeBlockMarkdown`, Fett-Grenzen in `inspectWriteup`). Quellenlink zeigt die Ziel-Domain plus `via <adapter>`; Feedback-Kästchen stehen nach dem Text.
- Parser: `extractWriteup` in `lib/issue-format.js`; Weekly-Blockgrenzen und Build-Anker-Stopp nur noch an echten Blocküberschriften (vorher am ersten `**`, hätte fette Begriffe abgeschnitten). Alte Issues bleiben lesbar.
- Nicht gemessen: Vergleichslauf `evals/deliver_model_compare.js` (Wortzahl, Review-Werte) braucht den API-Schlüssel; erster echter Beleg ist das nächste Daily.

## Technischer Stand 2026-11-21

- Scoring auf `claude-haiku-5-5`; Aufbereitung, Review, Weekly und Audio-Skript auf `claude-sonnet-5-5` seit 2026-11-22, Aufbereitung als strukturierte Ausgabe mit Wortbudget pro Block (Vergleichslauf in `evals/EVALS.md`, Konstanten in `lib/config.js`).
- Vorlesen über `gpt-realtime-2.1-mini` (Realtime-API, Stimme `cedar`, MP3 via `lame`); `gpt-4o-mini-tts` wird am 06.01.2027 abgeschaltet. Angaben zu `gpt-4o-mini-tts` und `onyx` weiter unten sind überholt.
- Haupttext-Extraktion mit defuddle (`lib/readable.js`), eigene Suchmuster als Rückfall.
- Prompt-Injection-Härtung (`sanitizeSourceText`, `cleanWriteup`) plus promptfoo-Eval (`evals/redteam/`, `injection.yml`, nur manuell).
- CI auf Node 26; Semgrep (`semgrep.yml`) bei Push/PR, vorerst nur als Warnung. Seit 2026-11-23 in `test.yml` ESLint (`js/recommended`, blockierend) und Tests mit Abdeckungsbericht (Zeilen rund 62 %). `npm test`: 116 Tests.
- 2026-11-23: Ausgabefilter `stripModelMarkup` vor dem Issue (Aufbereitung, Einleitung, Weekly; Injection-Fälle T13/T14); `promote-feedback.js` bricht bei kaputter `goldstandard.json` ab, statt sie zu überschreiben.

Aktueller Textstand: Die 21 Ausgaben der ersten Issue-Seite sind bereinigt; sieben Dailys enthalten nach der Auswahlkorrektur elf Beiträge. Der anschliessend bestätigte Erklärungsstil ist in den sechs nichtleeren Dailys und allen 14 Weeklys umgesetzt, mit mehr Hintergrund und praktischen Hinweisen. Alle 20 zugehörigen Hörfassungen sind aus diesen Texten erneut erzeugt. Details: `reviews/2026-10-08/STYLE-UPDATE.md`; die erste Korrekturfassung ist in `reviews/2026-10-08/CLEANUP.md` dokumentiert. Audio-Assets ohne aktuellen Link im Issue werden aus Archiv-Player und Podcast-Feed ausgeschlossen. Die folgenden datierten Abschnitte dokumentieren die Historie; widersprechende Angaben sind durch den Massstab oben ersetzt.

## Audio-Ausgabe für Daily (2026-06-09; TTS-Modell und Stimme überholt, siehe oben)

Konsum-Kanal ergänzt: das fertige Daily kann jetzt als Audio angehört werden (Input: ein Textblock wird morgens übersprungen, Audio unterwegs kommt durch).

- `lib/tts.js`: OpenAI `gpt-4o-mini-tts` via REST, Retry, Chunking (4096-Zeichen-Limit der Speech-API), MP3-Buffer-Concat.
- `lib/audio.js`: `generateDailyAudio()` – Claude (`AUDIO_SCRIPT_MODEL`) schreibt Sprech-Skript aus Überblick + finalen Aufbereitungen, TTS synthetisiert, Upload als Release-Asset.
- `lib/github.js`: `getOrCreateRelease` / `uploadReleaseAsset` (uploads.github.com, Binär) / `deleteReleaseAsset`. Rollierende Release `podcast`, Asset `daily-YYYY-MM-DD.mp3`.
- `deliver.js`: ruft Audio nach dem Rewrite-Loop, fügt `🎧 Audio-Version`-Link ins Issue, `run-summary.deliver.audio`.
- `scripts/build-archive.js`: liest Release-Assets, baut `_site/feed-daily.xml` (Podcast-RSS) + `<audio>`-Player auf Daily-Seiten, Feed im Index verlinkt.
- `.github/workflows/daily-news.yml`: `OPENAI_API_KEY`-Env ergänzt.
- Vollständig optional und fehlertolerant: ohne `OPENAI_API_KEY` exakt wie zuvor. Stimme `onyx` (Default, in `lib/config.js` `AUDIO_*`).
- Offen: GitHub-Secret `OPENAI_API_KEY` setzen + erster Live-Test; Weekly-Audio; ggf. Stimmen-Samples.

## Reliability-Fixes (2026-06-02)

Zwei intermittente Failures behoben, die seit Ende Mai mehrfach auftraten:

- **Batch-Hang-Fallback**: `claudeBatch` in `lib/claude.js` erkennt hängende Batches (0 Requests verarbeitet nach 10 min). Bricht den Batch per Cancel-API ab und wirft `BatchStuckError`. `score.js` fängt den Fehler und startet Sync-Fallback (`runWithConcurrency`, 5 parallele Requests) — kein Run-Abbruch mehr.
- **GitHub Issue 422**: `deliver.js` prüft Body-Länge vor dem API-Call. Überschreitet der Body 65.000 Zeichen, wird am letzten vollständigen Artikel-Trenner (`---`) abgeschnitten und ein Hinweis angehängt. Die lokale `summary-*.md` bleibt vollständig.

## Phase 7 – Architektur-Refactor (2026-05-20)

Grosser Aufräum-Pass: ~3000 LOC der Pipeline auf ~1800 LOC reduziert, ohne das Output-Verhalten zu ändern.

- Neues `lib/`-Verzeichnis mit `config`, `env`, `date`, `http` (SSRF-Schutz), `claude` (Retry + Prompt Caching), `github`, `text-utils`, `topic-overlap` (vereinheitlichte Token-Overlap-Heuristik), `schema` (Zod-Validierung), `store` (SQLite), `issue-format` (versionierte HTML-Kommentar-Metadaten).
- Adapter-Basis `adapters/_base.js` ersetzt 12× Copy-Paste-HTTP-/Parser-Code. Neue Quelle = ~10 LOC.
- Bug nebenbei gefixt: `huggingface.js` nutzte `parseAtom`, der Feed ist aber RSS – seit dem Format-Wechsel kamen 0 Artikel.
- Cross-Day-Dedup liest jetzt aus SQLite (`ki-news.db`, Tabelle `issue_articles`), Issue-Markdown nur noch als Fallback.
- Daily-Issue enthält pro Artikel `<!-- ki-news-meta: {...} -->`-Marker für robustes Re-Parsing durch Weekly + Dedup.
- Score-System-Prompt mit `cache_control: ephemeral` → Prompt Caching reduziert Token-Kosten bei mehreren Artikeln pro Lauf.
- Zod validiert `articles-*.json` und `scored-*.json` beim Lesen.

Dependencies neu: `better-sqlite3@12.10`, `zod@4.4`. Lokale DB `ki-news.db` ist gitignored.

## Was das System heute tut

Täglicher KI-News-Aggregator: ingest → score → deliver → GitHub Issue.
Läuft täglich um 05:30 UTC via GitHub Actions (inkl. Wochenende).
Watchdog-Workflow um 07:00 UTC existiert, ist aber gleich unzuverlässig wie der Haupt-Schedule (gleiche GitHub-Schedule-Mechanik). Kein verlässlicher Fallback.

## Review-Schlaufe mit Rewrite-Loop (neu, heute implementiert)

`deliver.js` führt nach der Aufbereitung automatisch eine Claude-Review durch:

1. Alle ausgewählten Artikel werden aus 4 Perspektiven bewertet:
   - Produkt-Relevanz, Technische Substanz, Lernwert, Aufbereitungsqualität
2. Zusätzlich werden die geschriebenen drei Blöcke (Was ist neu / Was es für die KI-Richtung heisst / Build-Anker) bewertet
3. Artikel mit `needs_rewrite=true` werden sofort mit `rewrite_hint` neu aufbereitet
4. Ergebnis (inkl. `process_adjustments`) landet in `run-summary-YYYY-MM-DD.json`

## Aktueller Stand der Adapter

Alle relevanten Adapter haben Artikel-Enrichment:
- hackernews, latentspace, willison, anthropic: schon länger
- interconnects, lastweekinai, aheadofai: heute hinzugefügt
- willison: fetcht zusätzlich externe Links wenn Seitentext < 2500 Zeichen

Adapter ohne Enrichment (nur RSS-Feed-Text): huggingface, thebatch, yannickilcher, venturebeat (überholt, siehe «Ingest-Stabilisierung 2026-11-21»)

## Weekly Digest (neu, heute implementiert)

`weekly.js` + `.github/workflows/weekly-digest.yml`:
- Läuft sonntags 08:00 UTC (nach dem Daily um 05:30 UTC)
- Holt die letzten 7 KI-Daily-Issues per GitHub API
- Parst alle Artikel, URL-Dedup über Tage
- Score-5-Artikel sind Pflicht – kommen immer ins Issue, keine Claude-seitige Selektion
- Claude wählt zusätzlich 1–2 Score-4-Artikel nach strategischer Bedeutung
- Synthetisiert per Claude Sonnet: Einleitung, Top-Entwicklungen (dreistufig: was passiert / Implikation / kritische Einordnung), Strömungen, Wochenimpuls
- Erstellt GitHub Issue `KI Weekly – KW XX (YYYY-MM-DD – YYYY-MM-DD)`

## Tagesübergreifende Dedup (neu, heute implementiert)

`deliver.js` filtert Artikel heraus, die bereits in einem der letzten 3 Issues erschienen sind:

- `fetchRecentlyPublishedUrls()` holt die letzten Issues via GitHub API
- Extrahiert Haupt-Artikel-URLs per Regex: `Score X/5 · [quelle](url)`
- Gefilterte URLs werden geloggt + in `run-summary.deliver.cross_day_dedup` protokolliert
- Fail-safe: bei API-Fehler oder fehlendem Token wird die Dedup übersprungen (kein Abbruch)

## Performance-Optimierungen 2026-05-10 (heute umgesetzt)

- `deliver.js`: Artikel-Aufbereitung parallel statt sequenziell (`Promise.all`) – ~4× schneller
- `deliver.js`: `raw_text` aus Review-Payload entfernt – ~2000 Input-Tokens/Run gespart
- `weekly.js`: `WEEKLY_PROMPT` von 7719 auf 1757 Zeichen gekürzt (-77%) – ~1500 Tokens/Run gespart

## Security Review 2026-05-10 (heute gefixt)

4 Criticals, 8 Warnings, 3 Infos – alle gefixt:
- **CR-01**: NEWSAPI-Key neu als `X-Api-Key` Header (nicht mehr Query-Parameter)
- **CR-02**: SSRF-Schutz via `isSafeUrl()` in allen Adaptern (blockiert http:, private IPs, Cloud-Metadata-Endpoints)
- **CR-03**: Prompt-Injection-Schutz: Artikel-Titel/-Text in `<artikel_titel>`/`<artikel_text>` XML-Tags gewrappt
- **CR-04**: `sanitizeMarkdown()` + `sanitizeUrl()` in deliver.js – alle externen Inhalte im Issue-Body sanitisiert
- **WR-01/02**: Statuscode-Prüfung + Redirect-Handling in 5 Adaptern nachgezogen
- **WR-03/04**: API-Error-Bodies in Logs auf 150/200 Zeichen gekürzt
- **WR-05**: 5 MB Response-Limit in allen Adaptern
- **WR-06**: `RUN_DATE` Regex-Validierung + `process.exit(1)` bei ungültigem Format
- **WR-07**: `applyFeedbackStates()` nutzt jetzt Regex statt String
- **WR-08**: Retry-Logik in `weekly.js` (max 2 Retries, exponentielles Backoff)
- **WR-09**: URL-Normalisierung in `ingest.js` (UTM-Parameter + Hash entfernt)
- **WR-10**: Score aus Issue-Body auf 1–5 geclampt in `weekly.js`

## Weekly-Bugfix 2026-05-24

Zwei zusammenhängende Bugs in `weekly.js` behoben:

1. **Upsert entfernt**: `weekly.js` hat bisher ein bestehendes Issue für dieselbe KW überschrieben statt ein neues zu erstellen. Ein manueller Trigger am Montag hat das Issue vom Sonntag 7 Tage später überschrieben. Jetzt wird immer ein neues Issue erstellt.
2. **weekRange() korrigiert**: Bei Aufruf an einem Nicht-Sonntag (manueller Trigger, Retry) wurde die laufende Woche berechnet. Neu: Rücksprung auf die letzte abgeschlossene Woche (letzter Sonntag als Ankerpunkt).

## Datengetriebene Pipeline-Verbesserungen 2026-05-25

Auswertung der letzten 15 Tage (342 bewertete Artikel, 14 Tage Artefakte):

**Adapter-Fixes** (truncated-Pre-Filter blockte strukturell):
- `anthropic.js`: Enrichment-Filter `/news/` → `/` damit `/glasswing`, `/81k-interviews` etc. nicht mehr truncated abgewiesen werden.
- `huggingface.js` + `thebatch.js`: `enrichFromUrl` aktiviert. Beide Feeds liefern nur Teaser.

**Neuer Adapter Golem.de** (15. Quelle): KI-gefilterter Adapter analog Heise, DACH-Perspektive mit Developer-Fokus.

**Topic-Dedup-Bugs**:
- Unicode-Tokenizer: `\W+` → `[^\p{L}\p{N}]+/u` damit deutsche Umlaute Wörter nicht splitten ("kündigt" war ["k","ndigt"]).
- Stopwords erweitert (google, ainews, heise, quoting, 2026, more, than, this, time, open, source, neue, nach): empirisch auf 15 Tagen 13 → 5 Dedups, dabei alle False-Positives entfernt (Adobe/Volvo/Smart-Home blieben fälschlich verschmolzen).

**Score-Kalibrierung**: Drei konkrete Anker-Beispiele aus Goldstandard in den Score-Prompt + explizite Negativ-Liste gegen Plugin-Bugfix-Overgeneralisierung.
- MAE 1.176 → 0.765 (-35%)
- Pearson 0.60 → 0.76 (+27%)
- Acc ±1: 76.5% → 88.2% (+11.7pp)

**Verworfen** (nicht ohne Evidenz umsetzen): Heise-Filter einengen war überflüssig — Heise-Artikel sind grossteils inhaltlich relevant; die 54%-Dominanz reflektiert echte DACH-KI-Coverage. Score-5-Kriterium "ausprobierbar" war eine Massstab-Anpassung. Score-1-Negativliste war Symptomdoktrin.

## Weekly-Format angeglichen 2026-05-24

`weekly.js` Prompt überarbeitet: Pro Artikel jetzt dieselbe Struktur wie Daily — `### Titel`, `Score X/5 · [quelle](url)`, alle 4 Feedback-Checkboxen, **Was ist neu** / **Was es für die KI-Richtung heisst** / **Build-Anker**. Einleitung, Strömungen der Woche und Wochenimpuls bleiben als wöchentliche Ergänzung erhalten. `maxTokens` 2800 → 4000.

## README-Überarbeitung 2026-05-24

README in zwei Schritten umgeschrieben:
- Zielgruppe (PM/PO, nicht Entwickler) und Editorial-Haltung (Build-Anker als Kern, Impact-First) deutlicher herausgestellt
- Sprache danach natürlicher gefasst: Labels wie "The gap this fills:" entfernt, Bullet-Listen in Fliesstext aufgelöst, symmetrische Satzpaare gebrochen

## Offene Punkte (nächste Session)

- Harter Gate: Artikel mit "Volltext nicht verfügbar" kommen nicht ins Issue
- PR-Mechanismus: `process_adjustments` → automatischer Pull Request
- eval-Goldstandard ausbauen (aktuell 8 Einträge, Ziel: 40)
- `evals/run_eval.py` Prompt mit `score.js` synchronisieren

## Bekannte Schwächen

- `"AI is breaking two vulnerability cultures"` (jefftk.com): raw_text dünn, Artikel kommt trotzdem ins Issue mit Disclaimer
- Review-Schlaufe kostet ~1 Sonnet-Call extra pro Run (~$0.02)
- Cluster-Bonus in score.js kann gelegentlich schwache Artikel hochheben

## Tiefgreifender Review + Komplettumsetzung 2026-06-11

Vier parallele Review-Agenten (Pipeline, Security/Infra, Adapter/Tests/Scripts, Hygiene/Doku) – alle Befunde umgesetzt, in 5 Commits gepusht:

**Hochprio-Fixes:** Rerun am selben Tag blockierte via Cross-Day-Dedup (Issue des Lauftags jetzt ausgeschlossen → Upsert/Feedback-Erhalt funktioniert); Unhandled Rejection in `uploadReleaseAsset`; LLM-Score-Clamping in `mapScoreToolInput`; `decodeHtmlEntities`-Reihenfolge (Double-Decoding); Tests laufen jetzt in CI (`test.yml`); Endlos-Redirect + fehlender SSRF-Schutz in `promote-feedback.js` (nutzt jetzt `lib/http.js`).

**Weitere Fixes:** Aufbereitungen fehlertolerant mit Concurrency-Limit 5 (`lib/concurrency.js`); Score-Totalausfall → Exit 1; Markdown-/Kommentar-Injection-Härtung (`sanitizeMarkdown` escaped `<`, Meta-Marker escaped `<>`, `sanitizeUrl` Klammern); Label-Filter + per_page=50 für Issue-Listen; Weekly liest primär Meta-Marker, filtert Wochenbereich, UTC-Datumslogik; RSS/RDF-Attribut-Items + rel=alternate-Linkwahl in `_base.js`; anthropic-Adapter nutzt `enrichFromUrl`; `DACH_AI_PATTERN` zentral; Workflows SHA-gepinnt, Input-Injection-Fix, Concurrency-Gruppen, permissions-Baseline; `normalizeUrl` → `lib/url.js`; busy_timeout; .env überschreibt keine Shell-Variablen mehr; itunes:image + generiertes Cover (`scripts/make-cover.js`); Weekly-Archiv-Sortierung jahreswechselfest.

**Neue Features:** Volltext-Gate (`thin_content_filtered`); `feedback-loop.yml` (sonntags 10:00 UTC: promote → Goldstandard-Commit → triggert eval.yml; Regression öffnet `eval-regression`-Issue); `scripts/feedback-stats.js` (Quellen-Statistik, Personalisierung light als Report); Weekly-Audio (`generateWeeklyAudio`, `feed-weekly.xml`); Stats-Seite (`scripts/export-stats.js` → `assets/stats.json` → `stats.html`); `evals/embedding_dedup_eval.js` (manuelles A/B Heuristik vs. Embeddings).

**Hinweis:** Abschnitte oben mit „Dedup letzte 3 Issues" und altem Weekly-Format sind überholt (historisches Log). TASK.md (Altlast) entfernt; doc-check.md korrigiert (15 Adapter, 7-Tage-Lookback, README/EVALS als Prüfpunkte ergänzt).

## Offene Punkte (nächste Session)

Siehe `.tasks/NEXT.md`: Embeddings-Eval auswerten, Goldstandard Richtung 40, Audio-Stimme bestätigen, PR-Mechanismus (zurückgestellt bis Goldstandard belastbar).

## Betriebsnachprüfung nach Freigabe 2026-10-08

`lib/adapter-alerts.js` gleicht Quellenwarnungen nach jedem Ingest ab, aktualisiert laufende Ausfälle und schliesst genaue Fetch-Warnungen bei erfolgreicher Erholung. Die a16z-Quelle nutzt nun `https://www.a16z.news/feed`; der alte Substack-Host wird in GitHub Actions blockiert. Lokaler Abruf der kanonischen Domain erfolgreich; Runner-Nachprüfung folgt im Daily-Lauf. VentureBeat bleibt mit HTTP 429 ein tatsächlicher Ausfall. Erreichbarkeit und Publikationsaktualität sind getrennt: der Yannic-Feed ist erreichbar, enthält im aktuellen Abruf aber nur ältere Einträge.

## Ingest-Stabilisierung 2026-11-21

Auslöser: Auswertung von neun Tagesläufen (11.–20.11.). 65 % der Heise-, 46 % der Hugging-Face- und alle a16z-Artikel bekamen pauschal Auto-Score 2, weil der Volltext fehlte; Anthropic, The Batch und VentureBeat lieferten seit Wochen nichts; drei geprüfte Fehlläufe brachen in der redaktionellen Auswahl ab.

- **Volltext:** `enrichFromUrl` ruft nur noch Artikel im 3-Tage-Fenster ab (vorher alle Feed-Einträge, rund 1400 Abrufe pro Lauf, dann verworfen). Limit 4 pro Host, ein Wiederholungsversuch, `autoSelectFamilyAttemptTimeout` 2 s, Netzwerkfehler ohne Meldung bekommen Code und URL. Leeres `<article>` fällt auf das ganze Dokument zurück (Hugging Face). a16z hat jetzt Enrichment. Lokaler Probelauf (mit defuddle-Extraktion aus PR 278): 111 Artikel, 11 ohne Volltext (7 Golem wegen Einwilligungs-Seite, 4 Hacker News), Heise 41 von 41 mit Volltext, Laufzeit rund 7 s. Die Wirkung in GitHub Actions ist noch nicht bestätigt.
- **Feeds:** Anthropic über `sitemap.xml` + Artikelseite, The Batch über `charonhub.deeplearning.ai/rss/`, The Verge (KI) ersetzt VentureBeat. Neues Warn-Issue `Feed veraltet` (30 Tage, Ausnahmen benevans/aheadofai).
- **Golem:** Artikelseiten leiten auf eine Einwilligungs-Seite um. Bisher ersetzte deren Text den Teaser (755 identische Zeichen je Artikel) und wurde bewertet. Jetzt bleibt der bereinigte Teaser (rund 120–190 Zeichen) → `truncated` → Auto-Score 2. Golem liefert damit faktisch keine Issue-Artikel mehr; Entscheid über Entfernen/Ersetzen offen.
- **Deliver:** `applySelection` verwirft einzelne ungültige Auswahl-Einträge und ordnet über Kandidaten-ID oder URL zu; Abbruch nur noch, wenn kein Eintrag gültig ist.
- **Nicht umgesetzt:** Mehrfachbewertung derselben URL an mehreren Tagen, Themen-Dedup über Allerweltswörter, Hacker-News-KI-Filter, Datums-/Überschriften-Prüfung im Review, verspäteter Schedule-Start. Feedback-Häkchen fehlen seit 2026-06-16; der Feedback-Loop läuft leer.
- Das offene Issue «Adapter stale: venturebeat» schliesst sich nicht mehr von selbst (Adapter entfernt) und muss von Hand geschlossen werden.
