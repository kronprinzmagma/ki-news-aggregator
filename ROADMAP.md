# Roadmap

## Phase 1 – Qualität

Ziel: Der tägliche Output ist dicht, produktrelevant und ohne Verwaltungs-/Tooling-Rauschen.

- [x] Scoring-Prompt auf Maker-Persona anpassen: Kriterium "Gibt das eine konkrete technische Idee für ein eigenes Projekt?" als primären Relevanz-Treiber
- [x] Schwellenwert-Logik: Nur Score >= 4 erscheint im Issue, Score 1–3 wird komplett verworfen (auch nicht als Link-Liste)
- [x] Redundanz-Filter: Zwei Artikel zum gleichen Trend → nur stärkster erscheint, kein Doppel-Entry im Issue
- [x] PM-Relevanz wieder als Primärfilter: Produktstrategie, Marktbewegung, Build-vs-Buy und eigene Prototypen schlagen reine Mini-Tool-Bastelbarkeit
- [x] Keine künstliche Quellenquote: Relevanz gewinnt, auch wenn mehrere Top-Artikel aus derselben Quelle kommen

---

## Phase 2 – Quellen

Ziel: Breitere und gezieltere Abdeckung der relevanten KI-Communitys.

- [x] Adapter: **The Batch / deeplearning.ai** – `adapters/thebatch.js`, seit 2026-11-21 offizieller deeplearning.ai-Feed (vorher Community-Feed via `Olshansk/rss-feeds`, im Oktober 2026 stehen geblieben)
- [x] Adapter: **Ahead of AI** (Sebastian Raschka) – `adapters/aheadofai.js`
- [x] Adapter: **Interconnects** (Nathan Lambert) – `adapters/interconnects.js`
- [x] Adapter: **Yannic Kilcher** – `adapters/yannickilcher.js`, YouTube Atom-Feed
- [x] HN-Adapter: Show-HN-Einträge als `hackernews-show` markiert, Scoring-Prompt deprioritisiert diese Quelle explizit
- [x] Adapter für Produkt-Updates (2026-12-01): Claude Articles, OpenAI News, Google Workspace Updates (Titel-Filter), The Decoder – 19 aktive Adapter

---

## Phase 3 – Output-Format

Ziel: Saubereres Issue-Format, keine abgeschnittenen Texte, automatische Hygiene.

- [x] Token-Limit-Bug in `deliver.js` beheben: max_tokens für Überblick und Artikel auf 400 erhöht
- [x] Issue-Template vereinfachen: Überblick-Block direkt nach Titel, ohne `## Überblick` / `## Artikel` Headings
- [x] Automatisches Schliessen alter Issues nach 7 Tagen via `close-old-issues.yml` (läuft täglich 07:30 UTC)

---

## Phase 4 – Robustheit (Code Review)

Ziel: Bekannte Schwachstellen aus Code Review 2026-05-08 beheben.

- [x] CR-03/CR-04: Defensives API-Response-Parsing + `.catch()` auf `main()` in allen drei Hauptdateien
- [x] WR-01: JSON-Parse mit try/catch in `score.js` und `deliver.js`
- [x] WR-02: Socket-Timeout in 6 Adaptern nachgezogen (willison, latentspace, aheadofai, lastweekinai, interconnects, yannickilcher)
- [x] WR-03: Redirect-Loop-Schutz in `venturebeat.js` und `huggingface.js`
- [x] WR-04/05/06/07/08 + IN-01/02/03: Kleinere Fixes (env-Parser, Redirect-Codes, Retry-After, Floskel-Satz, Dedup-Konsistenz, stopWords, Actions-Versionen)
- [x] Code Review 2026-05-09: CR-02 bis IN-04 umgesetzt (Socket-Timeouts, Redirect-Fixes, Entity-Decoding, Retry-After in deliver.js, Adapter-Robustheit)
- [x] Security Review 2026-05-10: CR-01 NEWSAPI-Key als Header, CR-02 SSRF-Schutz (`isSafeUrl()`) in allen Adaptern, CR-03 Prompt-Injection via XML-Tags, CR-04 GitHub-Issue-Sanitisierung; WR-01–10 und IN-01/03/04 vollständig gefixt
- [ ] Idee: API-Keys aus `.env` im Projektordner herausziehen → Shell-Profil (`~/.zprofile`) oder macOS Keychain; `.env` löschen. Hintergrund: Keys liegen aktuell als Klartext im Projektverzeichnis, auch wenn nicht in Git.

---

## Phase 5 – Selbstoptimierung

Ziel: Die Pipeline verbessert ihren Output eigenständig durch Review-gesteuerte Rewrites und Adapter-Anreicherung.

- [x] Review-Schlaufe bewertet geschriebenen Output (drei Blöcke) auf 4 Ebenen und gibt `rewrite_hint`
- [x] Rewrite-Loop: Artikel mit `needs_rewrite=true` werden sofort mit Review-Feedback neu aufbereitet
- [x] Bestandene Texte bleiben stehen, zweite Rewrite-Runde, Fett-Grenze ohne Rewrite (2026-11-25)
- [x] Artikel-Enrichment in allen relevanten Adaptern: interconnects, lastweekinai, aheadofai, willison (inkl. externer Link-Fetch)
- [x] Prompt-Verbesserungen: Halluzinations-Schutz, Build-Anker-Validierung, Thin-Input-Markierung
- [x] Tagesübergreifende URL-Dedup: Artikel aus den letzten 3 Issues werden vor Selektion gefiltert
- [x] Harter Gate: Artikel mit `"Volltext nicht verfügbar"` kommen nicht ins Issue (`thin_content_filtered` im run-summary)
- [ ] PR-Mechanismus: process_adjustments aus Run-Summary → automatischer Pull Request mit Prompt-/Parameter-Änderungen

---

## Phase 6 – Autonomie

Ziel: Das Tool arbeitet vollständig selbstständig und liefert auch Langzeit-Kontext.

- [x] Wöchentlicher Digest (Sonntag 08:00 UTC): Top-Entwicklungen, Strömungen, Wochenimpuls – als separates GitHub Issue (`weekly.js` + `weekly-digest.yml`)
- [ ] Monthly Digest (1. des Monats): Längerfristige Mustererkennung über 4 Wochen

---

## Phase 7 – Architektur-Refactor

Ziel: Code-Duplikation eliminieren, Re-Parsing der Issue-Markdowns durch persistente Datenbasis ersetzen, neue Adapter in ~10 Zeilen umsetzbar machen, Scoring-Kosten via Prompt Caching senken. Verhalten der Daily-/Weekly-Pipeline bleibt identisch.

- [x] `lib/`-Module: env, date, config, claude, github, http, text-utils, topic-overlap, schema, store, issue-format – eliminiert Triplet-Duplikate aus score/deliver/weekly
- [x] Adapter-Basis (`adapters/_base.js`) mit gemeinsamem HTTP/SSRF-Schutz, RSS-/Atom-Parser, Entity-Decoding und Content-Extraktion; alle 11 aktiven Adapter darauf umgestellt. Bugfix nebenbei: `huggingface.js` nutzte fälschlich `parseAtom`, obwohl der Feed RSS ist – seit dem stillen Format-Wechsel kamen 0 Artikel.
- [x] Topic-Overlap-Heuristik vereinheitlicht (vier fast-identische Token-Overlap-Funktionen → `lib/topic-overlap.js` mit `applyEventDedup` / `applyClusterBonus` / `dedupByTopic` / `findRelated`)
- [x] HTTP-Stack mit Prompt Caching auf dem Score-System-Prompt via `cache_control: ephemeral`
- [x] SQLite-Store (`lib/store.js`, `better-sqlite3`) mit `articles`, `scores`, `issues`, `issue_articles`; Cross-Day-Dedup liest aus DB statt aus Issue-Markdown
- [x] Versioniertes Issue-Format: pro Artikel HTML-Kommentar mit strukturierten Metadaten; Weekly liest primär daraus, Regex bleibt Fallback
- [x] Zod-Schema-Validierung beim Lesen von `articles-*.json` und `scored-*.json` (`lib/schema.js`)

---

## Phase 8 – Portfolio-Härtung

Ziel: Das Projekt für externe Leser (Recruiter, Hiring Manager, Builder-Community) sichtbar und lesbar machen, dabei zwei echte Engineering-Verbesserungen mitnehmen (Structured Outputs, Cost-Log) und EU-AI-Act-Disclosure-Pflicht ab 02.08.2026 erfüllen.

- [x] AI-Disclaimer im Issue-Header (EU AI Act Art. 50(4)): sichtbarer "🤖 KI-generiert"-Hinweis
- [x] "Warum diese 14 Quellen"-Block im README: bewusste Kuratierung als Statement, nicht Quellen-Maximierung
- [x] Mermaid-Architekturdiagramm im README: Pipeline-Flow von Ingest → Score → Deliver inkl. Review-Loop
- [x] Sample-Issue als `samples/example-daily.md` committen + im README verlinken
- [x] Cost-Log pro Run: `lib/claude.js` aggregiert `usage` (inkl. `cache_read_input_tokens`), persistiert in `run-summary-*.json` mit Kostenrechnung
- [x] Structured Outputs in `score.js`: Migration auf Anthropic-natives JSON-Schema via `tool_use` (eliminiert Regex-Strip + JSON.parse-Defensive)
- [x] Structured Outputs im Review-Pass von `deliver.js`: analog `tool_use` für das Review-JSON
- [x] Deliver-Eval: neues Eval in `evals/` mit LLM-as-Judge auf Faithfulness der 3-Block-Writeups + Marketing-Sprech-Detection
- [x] Cache-Hit-Regression untersucht: Haiku 4.5 hat ein Cache-Minimum von >2226 Tokens; Score-System-Prompt liegt knapp darunter. Akzeptiert – Batch API (-50%) kompensiert fehlende Cache-Hits mehr als ausreichend.

---

## Phase 9 – Differenzierung

Ziel: Über reine Funktionalität hinaus die Eigenarten dieses Projekts sichtbar machen – kuratierte Quellen, Review-Schlaufe als Asset, Build-Anker-Sammlung über Monate, operative Hygiene bei wachsender Quellenzahl.

- [x] A6: GitHub Pages-Archiv aller `summary-*.md`-Dateien (durchsuchbares Output-Archiv ohne Issue-API-Limits)
- [x] B4: Banned-Phrases-Detektion inline in Daily-Pipeline (deterministischer Regex aus Deliver-Prompt-Verboten, Treffer in `run-summary-*.json`)
- [x] B3: Review-Schlaufe sichtbar im Issue-Footer (`<details>` mit Rewrite-Count und Top-Prozess-Empfehlungen)
- [x] B1: Build-Anker als separate Markdown-Files unter `build-anchors/YYYY-MM-DD-slug.md` mit Frontmatter (durchsuchbarer Katalog praktischer Hinweise und älterer Projektideen)
- [x] A7: Adapter-Health-Metriken in SQLite + Auto-Issue bei stillen Adaptern (3 Tage 0 Artikel)

---

## Phase 10 – Cost-Optimierung

Ziel: Tageskosten von ~$0.36 auf ~$0.25 senken, ohne Qualitätsverlust. Strukturelles Defizit angreifen: bislang gingen alle Artikel ans LLM, auch die mit strukturell feststehender Bewertung oder bereits publizierte.

- [x] Pre-Filter: `quelle=hackernews-show` und `truncated=true` bekommen Auto-Score 2 ohne LLM-Call (Show-HN ist im Prompt eh deprioritisiert, truncated-Artikel sind zu dünn für sinnvolle Bewertung)
- [x] Pre-Dedup: Cross-Day-Dedup vor dem Scoring statt erst vor Deliver – bereits publizierte URLs gehen gar nicht ans LLM
- [x] Anthropic Batch API für Score: 50% Rabatt, asynchron (typisch <30min für 30-80 Calls). Default ON, `SCORE_USE_BATCH=false` als Escape-Hatch.
- [x] Feedback-Loop: vier Checkboxen pro Artikel (wertvoll/weiterverfolgen/schlecht-aufbereitet/irrelevant) + `scripts/promote-feedback.js` baut Goldstandard passiv aus Lese-Klicks auf

Effektive Cost-Reduktion (Smoke-Test 2026-05-22): Score von $0.23 auf $0.05 (-78%), Total von $0.36 auf $0.25 pro Run → ~CHF 7.50/Monat statt CHF 11.

---

## Phase 11 – Audio-Ausgabe (Konsum-Kanal)

Ziel: Nicht die Aufbereitung kippt bei täglichen Digests (die fängt die Review-Schlaufe ab), sondern der Konsum – ein Textblock wird morgens übersprungen, Audio unterwegs ist oft der einzige Slot, der durchkommt. Daher die fertigen Inhalte zusätzlich als Audio anhörbar machen.

- [x] Daily-Audio: `lib/tts.js` (OpenAI `gpt-4o-mini-tts`, Chunking, Retry) + `lib/audio.js` (Claude-Sprechfassung → TTS → Release-Asset). Optional via `OPENAI_API_KEY`, fehlertolerant (No-Op ohne Key).
- [x] Hosting via GitHub Release-Asset (`podcast`-Tag, `daily-YYYY-MM-DD.mp3`); `lib/github.js` mit `getOrCreateRelease` / `uploadReleaseAsset` / `deleteReleaseAsset`.
- [x] Podcast-RSS-Feed (`_site/feed-daily.xml`) + `<audio>`-Player auf den Daily-Detailseiten in `scripts/build-archive.js`; Feed im Index verlinkt.
- [x] `🎧 Audio-Version`-Link im Daily-Issue; Audio-Metadaten in `run-summary-*.json`.
- [x] Weekly-Audio nach gleichem Muster (`generateWeeklyAudio`, eigener Feed `feed-weekly.xml`, Player auf Weekly-Seiten)
- [x] Vorlesen auf `gpt-realtime-2.1-mini` (Realtime-API, LAME-Encoder) umgestellt, weil `gpt-4o-mini-tts` am 06.01.2027 abgeschaltet wird (2026-11-19)
- [ ] Stimmen-Samples vergleichen und Default-Stimme final wählen (aktuell `cedar`)
- [ ] Optional: Dialog-Stil (zwei Stimmen, NotebookLM-artig) evaluieren, falls Vorlese-Stil zu trocken

---

## Erledigte Punkte

- [x] Persona geschärft: PM/PO mit Hands-on-Ambition, aber ohne Backlog-/Sprint-/Stakeholder-Rauschen
- [x] Neues Output-Schema: drei Blöcke pro Artikel (Was ist neu / Produktrelevanz / Projektanker), historisch max. 120 Wörter; seit 2026-10-08 normalerweise 150–220, höchstens 300
- [x] Feedback-Checkboxen pro Daily-Artikel: besonders wertvoll / später weiterverfolgen
- [x] Claude-only Review-Schlaufe in `deliver.js`: ausgewählte Artikel + bis zu zwei ausgeschlossene Beispiele je Score 1/2/3, Veröffentlichungsgate mit Quellentext, vollständiger Review-Abdeckung und Prüfung nach Rewrite
- [x] Latent-Space- und Simon-Willison-Adapter reichern dünne Feed-Texte aus der Artikelseite an
- [x] Leerer Tag erzeugt kein Issue
- [x] Issue-Titel vereinheitlicht auf `KI Daily – YYYY-MM-DD`
- [x] Themen-Dedup über Titel-Wort-Overlap
- [x] Daily-Schedule läuft täglich um 05:30 UTC; leere Tage erzeugen kein Issue
- [x] Anthropic-News-Adapter vorhanden und aktiv
- [x] Laufdatum gehärtet: Score und Deliver verwenden nur noch Dateien desselben Run-Datums, kein Fallback auf alte Artefakte
- [x] Weekly-Bugfix (2026-05-24): Upsert-Logik entfernt – jeder Lauf erstellt ein neues Issue. `weekRange()` berechnet bei Nicht-Sonntag die letzte abgeschlossene Woche, damit manuelle Trigger am Montag nicht die laufende Woche beschreiben.
- [x] Datengetriebene Pipeline-Verbesserungen (2026-05-25): Adapter-Enrichment für Anthropic/HuggingFace/TheBatch, Golem als 15. Quelle, Unicode-Tokenizer-Fix in Topic-Dedup, Stopwords gegen Buzzword-Overlap, Score-Anker im Prompt. MAE gegen Goldstandard 1.18 → 0.77 (-35%).
- [x] Batch-Hang-Fallback (2026-06-02): `claudeBatch` erkennt hängende Batches (succeeded=0 nach 10 min) via `BatchStuckError`, bricht serverseitig ab und fällt auf Sync-Modus (5 parallele Requests) zurück statt zu failen.
- [x] GitHub Issue Body-Limit (2026-06-02): `deliver.js` kürzt Issue-Body vor API-Call auf max. 65.000 Zeichen (letzter vollständiger Artikel-Trenner) — verhindert HTTP 422 bei Tagen mit vielen Score-4-Artikeln.

---

## Phase 12 – Review-Härtung & Feedback-Automatisierung (2026-06-11)

Ziel: Befunde des tiefgreifenden Multi-Agenten-Reviews vollständig umsetzen und den Feedback-Kreis schliessen.

- [x] Hochprio-Fixes: Rerun-Dedup (Issue des Lauftags ausgeschlossen), Score-Clamping, Unhandled Rejection im Asset-Upload, Entity-Decoding-Reihenfolge, Endlos-Redirect in promote-feedback
- [x] Robustheit: fehlertolerante Aufbereitungen mit Concurrency-Limit, Exit 1 bei Score-Totalausfall, Injection-Härtung (Markdown, Meta-Marker, URLs, Workflow-Inputs)
- [x] CI: test.yml (npm test bei Push/PR), Actions SHA-gepinnt, Concurrency-Gruppen, permissions-Baseline
- [x] CI-Paket (2026-11-23): ESLint `js/recommended` blockierend und Testabdeckung (`--experimental-test-coverage`) in test.yml
- [x] Feedback-Loop automatisiert: feedback-loop.yml (promote → Goldstandard-Commit → Scoring-Eval), eval-regression-Issue bei MAE > 1.5, Quellen-Feedback-Statistik (scripts/feedback-stats.js)
- [x] Stats-Seite im Pages-Archiv: scripts/export-stats.js → assets/stats.json → stats.html (Kosten/Tag, Cache-Hit-Rate, Quellen, Adapter-Health)
- [x] Podcast verzeichnis-tauglich: itunes:image + generiertes Cover (scripts/make-cover.js)
- [x] Embeddings-Dedup-Eval als manuelles A/B-Experiment (evals/embedding_dedup_eval.js)
- [x] Embeddings-Eval ausgewertet (Lauf 2026-06-11): Heuristik gewinnt, kein Produktions-Umbau (Details `evals/EVALS.md`)

## Redaktionelle Korrektur – 2026-10-08

- [x] Persönlicher Nutzen ohne Engineering-Wissen statt Entwickler-News (Themenwahl seit 2026-11-25 ersetzt durch PO/Builder-Profil in `lib/persona.js`)
- [x] Höchstens fünf Daily-Artikel, einfache Überschriften und kurze Versuche
- [x] Clientseitige Schema-/Token-Abbruch-Prüfung und Quellentreue-Gate
- [x] Wort-Cluster-Bonus aus der Produktionsauswahl entfernt
- [x] Zeichensatzkorrektur für RSS und Audio-Neuvertonung bestehender Issues

## Bestätigter Erklärungsstil – 2026-10-08

- [x] Leser bestätigt den ausführlicheren Entwurf: Daily normalerweise 150–220 Wörter, maximal 300; Hintergrund und Grenzen verständlich ohne Originalquelle.
- [x] Praktischer Hinweis ersetzt Pflicht-Build-Übung; Weekly drei erklärende Themen (gesamt etwa 650–800, maximal 900 Wörter).
- [x] Parser, Audio-Prompts, Hinweiskatalog und Deterministik unterstützen neue und historische Blocknamen.

## Betriebsnachprüfung 2026-10-08

- [x] a16z-Feed auf die offizielle Newsletter-Domain umgestellt
- [x] Quellenwarnungen aktualisieren und nach Abruf-Erholung automatisch schliessen; Aktualität separat kennzeichnen

## Ingest-Stabilisierung 2026-11-21

- [x] Altersfilter vor dem Volltext-Abruf (vorher rund 1400 unnötige Abrufe pro Lauf), Limit pro Host, ein Wiederholungsversuch
- [x] Anthropic über Sitemap + Artikelseite, The Batch über offiziellen Feed, The Verge (KI) ersetzt VentureBeat (dauerhaft HTTP 429)
- [x] Warn-Issue `Feed veraltet` für erreichbare Feeds ohne frischen Eintrag
- [x] Hugging-Face-Volltext (leeres `<article>`), a16z-Volltext, Golem-Teaser bereinigt und Einwilligungs-Seiten erkannt
- [x] Redaktionelle Auswahl verwirft einzelne ungültige Einträge statt den Lauf abzubrechen
- [ ] Golem: ohne Volltext faktisch stumm – entfernen oder ersetzen (Entscheid offen)
- [ ] Bereits bewertete Artikel mit unverändertem Text nicht erneut bewerten
- [ ] Themen-Dedup nicht auf Allerweltswörter (`ki`, `agenten`) stützen; Hacker News auf KI-Bezug filtern
- [ ] Review: Jahreszahlen und Zahlen in Überschriften gegen die Quelle prüfen

## Modelle, Sicherheit, CI – 2026-11

- [x] Scoring auf `claude-haiku-5-5`; Aufbereitung bleibt nach Vergleichslauf auf `claude-sonnet-4-6` (`lib/config.js`, `evals/deliver_model_compare.js`)
- [x] Aufbereitung, Review, Weekly und Audio-Skript auf `claude-sonnet-5-5`: Länge über strukturierte Ausgabe mit Wortbudget pro Block begrenzt, Vergleichslauf 2026-11-22 (`evals/EVALS.md`)
- [x] Prompt-Injection-Härtung (`sanitizeSourceText`, `cleanWriteup`) und promptfoo-Eval mit festen Fällen (`evals/redteam/`, `injection.yml`)
- [x] Ausgabefilter vor dem Issue (`stripModelMarkup`, 2026-11-23): keine HTML-Kommentare (gefälschte Meta-Marker), rohen Tags oder Checkbox-Zeilen aus Modelltext; Injection-Fälle T13/T14
- [x] Haupttext-Extraktion mit defuddle, eigene Suchmuster als Rückfall (`lib/readable.js`)
- [x] Semgrep-Prüfung in CI (vorerst nur Warnung), CI auf Node 26

## Phase 13 – Review-Routine für laufende Qualität (ab 2026-12-04)

Ziel (Nils): Die wichtigsten News sind abgedeckt, sauber aufbereitet, und für PO/PM ist die Relevanz klar. Konzept und Referenzen: `docs/specs/SPEC-review-routine.md`. Ein Baustein pro PR, jeweils mit Test und Doku-Check.

- [x] A Abdeckungs-Abgleich jede Woche gegen Wochenrückblicke; jede Lücke mit Ursache (Quelle fehlt / Score < 4 / nicht ausgewählt), Recall in `assets/stats.json` (`lib/coverage.js`, `scripts/coverage-check.js`, `coverage-check.yml` sonntags 09:00 UTC, 2026-12-04)
- [ ] C Fehlerarten-Katalog: einmalige Durchsicht von 30–50 Daily-Artikeln mit Pass/Fail und einem Satz Kritik (`evals/review-ui/`), jeder Fehler wird Regressionsfall
- [ ] B Prüf-KI auf Ja/Nein-Kriterien mit Begründung, fester Anker-Satz (10–15 Texte) gegen Urteils-Drift, Übereinstimmung mit Nils als Cohens Kappa
- [ ] D Feedback auf eine Wochenfrage im Weekly reduzieren (wertvollster, überflüssigster Artikel, was fehlte)
- [ ] E Wochenbericht mit höchstens drei Änderungsvorschlägen als PR, je mit Eval vorher/nachher (ersetzt den offenen Punkt «PR-Mechanismus» aus Phase 5)
- [ ] Später: GEPA/DSPy für den Scoring-Prompt erst ab ≥ 60 unabhängigen Labels mit Testsplit
