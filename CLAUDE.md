# ki-news-aggregator

CLI-Tool, das täglich KI-relevante Artikel aus mehreren Quellen aggregiert, per Claude API auf Relevanz scored und als kompaktes GitHub-Issue ausgibt.

## Architektur

Drei Bausteine, sequenziell:

1. **Ingest** – Artikel aus heterogenen Quellen holen und in ein einheitliches JSON-Schema normalisieren (titel, url, datum, quelle, rohtext)
2. **Score** – Jeden Artikel per Claude API bewerten (Relevanz-Score 1-5, Einzeiler-Begründung), strukturierter JSON-Output
3. **Deliver** – Top-Artikel als Markdown-Summary speichern und als GitHub Issue veröffentlichen

## Stack

- Node.js, keine Frameworks
- Claude API via REST: `claude-haiku-5-5` fürs Scoring, `claude-sonnet-5-5` für Delivering, Review, Weekly und Audio-Skript. Strukturierte Outputs via Tool-Use, auch für die Aufbereitung selbst (ein Feld mit Wortbudget pro Block, `WRITEUP_BLOCKS`/`formatWriteup` in `lib/editorial.js`). `lib/claude.js` (`buildMessageParams`) setzt für 5.5-Modelle die nötigen Parameter: Denken aus (Haiku `disabled`, Sonnet `between_tools`), bei Sonnet 5.5 kein erzwungenes Werkzeug (`auto` plus Anweisung). Modellwechsel nur nach Vergleichslauf (`evals/run_eval.js`, `evals/deliver_model_compare.js`, Injection-Eval).
- OpenAI API via REST: `gpt-realtime-2.1-mini` über die Realtime-API (WebSocket) für die optionale Audio-Hörfassung von Daily und Weekly; der LAME-Encoder (`lame`, Rückfall ffmpeg) kodiert das gelieferte PCM zu MP3. `gpt-4o-mini-tts` wird am 06.01.2027 abgeschaltet. Nur aktiv, wenn `OPENAI_API_KEY` gesetzt ist – sonst No-Op.
- Geteilte Module in `lib/`: `claude` (Retry mit exponentiellem Backoff + Jitter, Caching), `github` (inkl. Release-Asset-Upload), `http` (SSRF-Schutz, Header-Drop bei Cross-Host-Redirects), `persona` (gemeinsames Leserprofil), `review-loop` (Prüfung und Überarbeitung vor der Veröffentlichung), `config` (Modelle, Schwellwerte, Stopwords, `DACH_AI_PATTERN`), `text-utils`, `url` (`normalizeUrl` für Dedup), `concurrency` (`runWithConcurrency`, geteilt von score + deliver), `topic-overlap` (vereinheitlichte Heuristik), `schema` (Zod), `store` (SQLite), `issue-format` (versionierte HTML-Kommentar-Metadaten, `parseArticleSections`), `tts` (OpenAI Realtime-Vorlesen, Chunking, Transkript-Prüfung, MP3 via lame), `audio` (Daily-/Weekly-Hörfassung: Skript → TTS → Release-Asset), `env`, `date`, `coverage` (Abdeckungs-Abgleich)
- Adapter-Basis in `adapters/_base.js`: HTTP-GET, RSS-/Atom-Parsing, Content-Extraktion, Enrichment. Haupttext kommt seit 2026-11-19 aus der Bibliothek defuddle (`lib/readable.js`, DOM via linkedom, `useAsync: false` = keine eigenen Netzabrufe); die eigenen Suchmuster (`extractArticleText`) greifen nur, wenn defuddle unter 300 Zeichen liefert und sie mehr finden (`extractBodyText`)
- SQLite-Persistenz (`better-sqlite3`, lokale `ki-news.db`) für Cross-Day-Dedup und Run-Historie; JSON-Files (`articles-*.json`, `scored-*.json`, `run-summary-*.json`) bleiben als Audit-Artefakte

## Quellen (Baustein 1)

- RSS/Atom-Feeds: Simon Willison, Latent Space, Anthropic News, Hacker News, Last Week in AI, The Verge (KI-Ressort), Hugging Face, Ahead of AI, Interconnects, The Batch, Yannic Kilcher, Ben Evans (Strategie/Markt), a16z News (`www.a16z.news/feed`, KI-gefiltert), Heise Online (DACH-Perspektive, KI-gefiltert), Golem (DACH-Perspektive mit Developer-Fokus, KI-gefiltert), Claude Articles (`claude.com/resources/articles/rss.xml`, Produktmeldungen zu den Claude-Apps), OpenAI News (`openai.com/news/rss.xml`), Google Workspace Updates (Titel-gefiltert), The Decoder (deutschsprachig)
- NewsAPI-Adapter existiert, ist aber aktuell nicht im Haupt-Ingest aktiviert
- KI-Pattern-Filter bei a16z, Heise und Golem: nur Artikel mit AI-/KI-Keywords im Titel oder Rohtext kommen durch
- Google Workspace: Filter nur auf den Titel (`WORKSPACE_AI_PATTERN` in `lib/config.js`: AI, Gemini, Agent, MCP, NotebookLM), weil Gemini in vielen Admin-Meldungen und Wochen-Zusammenfassungen nur am Rand vorkommt; AI-Meldungen ohne diese Wörter im Titel fallen weg. Abruf über `feeds.feedburner.com/GoogleAppsUpdates` (Ziel der offiziellen Blog-Weiterleitung, per HTTPS); der Feed liefert den Volltext
- The Decoder: kein KI-Filter, Feed-Seiten 1 und 2 (je 10 Einträge, eine Seite deckt etwa einen Tag), «Webinar |»-Einträge ausgeschlossen; `cleanDecoderText` entfernt Bildnachweis, Abo-Werbung und «Im Kontext»-Titel. OpenAI: `cleanOpenAiText` schneidet die «Keep reading»-Titel ab
- Ohne Adapter: Release Notes der Claude-Apps im Help Center (kein Feed gefunden); Claude Platform Release Notes (Feed vorhanden, aber API-Changelog mit Einträgen, die sich in der URL nur im Anker unterscheiden – `normalizeUrl` entfernt ihn); Claude-Code-Changelog (Feed vorhanden, Versionslisten)
- Anthropic hat keinen RSS-Feed: Kandidaten aus `anthropic.com/sitemap.xml` (kürzlich geänderte `/news/`-Seiten), Titel/Text/Veröffentlichungsdatum von der Artikelseite. The Batch kommt aus dem offiziellen deeplearning.ai-Feed (Volltext in `content:encoded`). Keine Drittanbieter-Scraper-Feeds mehr.
- Golem leitet Artikelabrufe auf eine Einwilligungs-Seite um; Volltext ist nicht erreichbar. Golem-Artikel behalten den (bereinigten) Teaser und gelten als `truncated` (Auto-Score 2) – die Quelle liefert so faktisch keine Issue-Artikel.

**Volltext-Abruf (`enrichFromUrl` in `adapters/_base.js`):** nur für Artikel im Ingest-Fenster (`MAX_ARTICLE_AGE_DAYS`, 3 Tage ab Laufdatum) – der Altersfilter greift also vor dem Abruf, nicht erst danach. Höchstens `ENRICH_HOST_CONCURRENCY` (4) gleichzeitige Abrufe pro Host, ein Wiederholungsversuch bei vorübergehenden Fehlern (Timeout, Netzwerk, 408/429/5xx; gilt auch für Feed-Abrufe). Liefert ein `<article>`/`<main>`-Ausschnitt unter 300 Zeichen, zählt das ganze Dokument. Einwilligungs-Seiten ersetzen den Teaser nicht. Adapter-Timeout 90 s.

Quellenwarnungen werden über `lib/adapter-alerts.js` abgeglichen: bestehende Ausfälle aktualisieren, nach erfolgreichem Abruf die genaue Fetch-Warnung schliessen. Ein erreichbarer Feed mit alten Einträgen gilt dadurch nicht automatisch als aktuelle Nachrichtenquelle: Liegt der neuste Eintrag mehr als `FEED_FRESHNESS_WARN_DAYS` (30) Tage zurück, entsteht ein Issue `Feed veraltet: <adapter> (neuster Eintrag YYYY-MM-DD)` (Label `adapter-stale`), das sich bei einem frischen Eintrag schliesst. Ausgenommen sind Quellen mit seltenen Beiträgen (`FEED_FRESHNESS_EXEMPT`: benevans, aheadofai).

## Akzeptanzkriterien Baustein 1 (Ingest)

- CLI-Befehl `node ingest.js` holt Artikel aus mindestens 2 Quellen
- Jede Quelle hat einen eigenen Adapter (eigenes Modul)
- Alle Adapter liefern dasselbe JSON-Schema zurück
- Duplikate werden per URL erkannt und gefiltert
- Ergebnis wird als JSON-File gespeichert (z.B. articles-2025-04-08.json)
- Fehler einzelner Quellen brechen nicht den ganzen Lauf ab

## Persona

Erfahrene Senior-Produktperson, die sich hands-on Richtung KI-Builder entwickelt. Setzt eigene Tools mit Claude Code und Anthropic API um. Will die Entwicklungsrichtung der KI für strategische Positionierung verstehen. **Nicht Teil der Persona:** Backlog-Pflege, Tickets, Stakeholder-Kommunikation, Sprint-Mechanik.

## Akzeptanzkriterien Baustein 2 (Score)

- CLI-Befehl `node score.js` liest `articles-YYYY-MM-DD.json` für `RUN_DATE` oder das heutige UTC-Datum ein
- Jeder Artikel wird per Claude API (`claude-haiku-5-5`) bewertet
- Relevanzprofil: eine Quelle in `lib/persona.js` (`PERSONA`, `TOPIC_RULES`) für Scoring, Auswahl und Review. Relevant: Modelle/Fähigkeiten, Agenten-Praxis und Evals, KI in digitalen Produkten, messbare Belege, Regulierung mit Produktfolge. Höchstens 2: kein KI-Kern, Gadgets, KI-Streit in Kunst/Musik/Film/Foto, Finanzierung. «Ohne Engineering-Wissen» gilt für die Darstellung, nicht für das Thema
- Niedrige Relevanz: generische "KI verändert Branche"-Artikel, reine VC-Meldungen, Show-HN ohne Differenzierung, Marketing ohne neue Capability
- Antwort als strukturierter JSON: score (1-5), begründung (1 Satz)
- Rate Limiting: maximal 5 parallele Requests, Retry bei 429
- Ergebnis wird als scored-YYYY-MM-DD.json gespeichert (alle erfolgreich bewerteten Artikel; Score 1/2/3 bleibt fuer Review sichtbar)

## Akzeptanzkriterien Baustein 3 (Deliver)

- CLI-Befehl `node deliver.js` liest `scored-YYYY-MM-DD.json` für dasselbe Laufdatum ein
- Nur Artikel mit Score >= 4 werden verwendet
- Themen-Dedup: Bei gleichen Themen nur den stärkeren Artikel behalten
- Redaktionelle Auswahl: höchstens fünf relevante Artikel (`DAILY_MAX_ARTICLES`), weniger ist gut. Das Modell gibt Kandidaten-ID und URL zurück; einzelne ungültige Einträge (unbekannte/doppelte Quelle, kein Titel) werden verworfen und geloggt, der Lauf bricht nur ab, wenn kein einziger Eintrag gültig ist. Keine Auffüllung mit Plugin-/SDK-/Infrastruktur-News. Wort-Overlap gibt keinen Score-Bonus mehr.
- Jeder Artikel wird per Claude API aufbereitet in genau drei Blöcken (normalerweise 150–220 Wörter, max. 300):
  1. **Was ist neu**: belegte Änderung, Funktion, nötiger Hintergrund, wichtige Bedingungen und Grenzen; Kernsatz zuerst, dann 2–4 Stichpunkte `- **Stichwort:** Satz` für harte Fakten (Verfügbarkeit, Preis, Leistung, Grenzen), Hintergrund als kurzer Absatz
  2. **Was es für die KI-Richtung heisst**: ein erklärender Absatz zum persönlichen Nutzen, klare Trennung von Fakten und vorsichtiger Einordnung
  3. **Praktischer Hinweis**: nützlicher Gesichtspunkt für Nutzung oder Entscheidung; nur bei echtem Nutzen ein kleiner Vergleich. Keine Pflichtübung, kein Entwickler-Setup, kein blosses Nachlesen der Originalquelle. Alte Build-Anker bleiben lesbar.
- Lesbarkeit (seit 2026-11-23): pro Artikel 3–6 fett markierte Schlüsselbegriffe, nie ganze Sätze (`inspectWriteup` bemängelt mehr als 8 fette Stellen oder fette Stellen über 8 Wörter). `formatWriteup` vereinheitlicht Stichpunkte, setzt Leerzeilen, entfernt Überschriftszeichen und nimmt überzähliges Fett selbst zurück (`limitBold`), ohne Rewrite. Reihenfolge je Artikel: Titel, Quellenzeile `Score X/5 · [domain](url) · via <adapter>` (Linktext ist die Ziel-Domain), Aufbereitung, danach die Feedback-Kästchen. Weekly, Audio-Refresh, Build-Anker und Deliver-Eval lesen die Aufbereitung über `extractWriteup` (`lib/issue-format.js`) und enden erst an der nächsten Blocküberschrift, nicht am ersten `**`.
- Verständlichkeit ist Pflicht: Zielperson ist eine Produktperson OHNE tiefes Engineering-Wissen. Jeder Fachbegriff, jedes Kürzel und jede Benchmark-/Parameter-Zahl, die nicht sofort einzuordnen ist, wird in einem Halbsatz erklärt oder weggelassen (deutsch wie englisch, auch Zahlen). Gilt für alle drei Blöcke und die Einleitung.
- Jeder Artikel enthält im Issue vier Feedback-Checkboxen: zwei positive (`Besonders wertvoll`, `Später weiterverfolgen`) und zwei negative (`Zu kompliziert erklärt`, `Thema nicht relevant`). Die negativen Labels sind bewusst trennscharf: `Zu kompliziert erklärt` misst die Aufbereitung (Verständlichkeit), `Thema nicht relevant` misst die Auswahl – vorher als `Schlecht aufbereitet`/`Irrelevanter Inhalt` vermischt. Negative Häkchen sind das spätere Trainingssignal für Prompt-Iteration und Goldstandard-Erweiterung. Häkchen persistieren über Issue-Rewrites via `extractFeedbackStates` / `applyFeedbackStates` (Match per Label; alte Labels werden bei offenen Issues nicht über den Rename hinweg übernommen). `scripts/promote-feedback.js` matcht beide Label-Varianten.
- Überblick aus der finalen Auswahl: zwei Sätze, maximal 50 Wörter, belegte Nachricht und Nutzen
- Issue-Titel: `KI Daily – YYYY-MM-DD`
- Issue-Body startet mit AI-Disclaimer als Blockzitat (EU AI Act Art. 50(4)): kennzeichnet maschinengenerierten Inhalt
- Leerer Tag (kein Artikel >= 4): **kein Issue**, nur Log-Ausgabe
- Tagesübergreifende Dedup: Artikel, die bereits in einem der letzten 7 Issues erschienen sind (URL-Match auf normalisierten URLs oder Titel-Ähnlichkeit ≥ 3 gemeinsame Schlüsselwörter), werden vor der Selektion gefiltert. Das Issue des laufenden Tages ist ausgeschlossen – ein Rerun am selben Tag aktualisiert so das bestehende Issue (Upsert + Feedback-Erhalt) statt leer auszugehen. Quelle ist primär die SQLite-DB (`ki-news.db`, Tabelle `issue_articles`); fällt zurück auf das Parsen der letzten GitHub-Issues (Label `summary`), wenn die DB leer ist. Kandidaten, die die Review-Schlaufe in diesen Tagen ausgeschlossen hat (Tabelle `quality_rejections`), werden ebenfalls nicht erneut vorgelegt (`deliver.previously_rejected`). Lookback-Tage und Schwellwert sind in `lib/config.js` (`CROSS_DAY_DEDUP_LOOKBACK`, `CROSS_DAY_TITLE_SIMILARITY_THRESHOLD`) konfigurierbar.
- **Volltext-Gate:** Artikel, deren finale Aufbereitung oder Rohtext „Volltext nicht verfügbar" enthält, kommen unabhängig vom Score nie ins Issue; Ausschlüsse landen im run-summary unter `thin_content_filtered`.
- Robustheit: Aufbereitungen laufen mit Concurrency-Limit 5 und Fehlertoleranz (ein fehlgeschlagener Call verwirft nur diesen Artikel); schlagen in score.js >50% der LLM-Calls fehl, bricht der Lauf mit Exit 1 ab (API-Ausfall ≠ leerer Tag); der LLM-Score wird clientseitig geclampt (1–5), bevor er in scored-*.json landet.
- Issue-Body enthält pro Artikel einen versionierten HTML-Kommentar-Marker `<!-- ki-news-meta: {...} -->`. Weekly und Cross-Day-Dedup lesen primär aus diesen Markern, fallen auf das `Score X/5 · [...](...)`-Regex zurück (Backwards Compatibility).
- Speichert als summary-YYYY-MM-DD.md
- Schreibt zusätzlich `run-summary-YYYY-MM-DD.json` als Debug-/Audit-Artefakt
- **Audio-Hörfassung (optional, Konsum-Kanal):** Ist `OPENAI_API_KEY` gesetzt, wird nach dem Rewrite-Loop eine gesprochene Fassung erzeugt (`lib/audio.js`): Claude (`AUDIO_SCRIPT_MODEL`) schreibt aus Überblick + finalen Aufbereitungen ein Sprech-Skript (Markdown/Links raus, Überschriften als Übergänge, Intro mit KI-Disclaimer), OpenAI `gpt-realtime-2.1-mini` (Realtime-API, Stimme `AUDIO_VOICE`, Default `cedar`) liest das Skript stückweise wörtlich vor; das Transkript jedes Stücks wird gegen den Text geprüft, `lame` kodiert MP3, das als Asset der rollierenden Release `AUDIO_RELEASE_TAG` (`podcast`) hochgeladen wird (`daily-YYYY-MM-DD.mp3`). Das Issue erhält einen `🎧 Audio-Version`-Link, die Metadaten landen in `run-summary`. Fehlt der Key oder schlägt ein Schritt fehl, ist es ein No-Op – der Daily-Lauf bricht nie daran ab. `scripts/build-archive.js` baut daraus einen Podcast-RSS-Feed (`_site/feed-daily.xml`) und bettet einen Player auf den Daily-Detailseiten ein. Konfiguration in `lib/config.js` (`AUDIO_*`). Das Weekly hat eine analoge Hörfassung (`generateWeeklyAudio`, Asset `weekly-YYYY-MM-DD.mp3` mit dem Sonntags-Datum, Feed `_site/feed-weekly.xml`).
- Führt eine Claude-only Review-Schlaufe aus: ausgewählte Issue-Artikel plus bis zu zwei ausgeschlossene Beispiele je niedriger Score-Stufe 1, 2 und 3 werden auf 6 Ebenen geprüft (Produkt-Relevanz, Technische Substanz, Lernwert, Aufbereitungsqualität, Quellentreue anhand des Originaltexts (`faithfulness`), Verständlichkeit für nicht-technischen Produktleser `comprehension_nontechnical` 1–5) – inkl. Bewertung der geschriebenen drei Blöcke. Produkt-Relevanz, Quellentreue und Verständlichkeit müssen jeweils mindestens 4 sein; Input gut und Issue-Fit stark. Rewrites werden erneut geprüft. Fehlendes/ungültiges Review oder Token-Abbruch stoppt Veröffentlichung; schwache finale Texte werden ausgeschlossen.
- Rewrite-Loop (`lib/review-loop.js`): Bestandene Texte bleiben unverändert und werden nicht erneut geprüft. Schwache Texte werden mit konkretem Hinweis überarbeitet und einzeln neu geprüft, höchstens zwei Runden (`MAX_REWRITE_ROUNDS`), danach Ausschluss. Irrelevante Themen und dünne Quellen fallen ohne Rewrite weg. Bei reinem Formfehler verlangt der Hinweis unveränderten Inhalt. Jeder Rewrite-Grund steht in `run-summary` unter `deliver.rewrite_log`; `review` enthält pro Artikel die letzte Bewertung
- Ergebnis und `process_adjustments` landen in `run-summary-YYYY-MM-DD.json`
- Tonalität: Deutsch, Schweizer Hochdeutsch, direkt (ß wird im Code durch ss ersetzt, `toSwissSpelling`). Der Quelltext ist auf 8000 Zeichen gekürzt; die Kürzung wird im Text nie erwähnt (Prompt und `inspectWriteup`).

## Weekly Digest (`weekly.js`)

- CLI-Befehl `node weekly.js` erstellt ein wöchentliches Synthese-Issue
- Holt die Daily-Issues der ausgewiesenen Woche per GitHub API (Label-Filter `summary`, Wochenbereichs-Filter aus dem Issue-Titel), parst die Artikel primär aus den `ki-news-meta`-Markern (Regex nur als Fallback), URL-Dedup über Tage
- **Themen-zentriert (kein Artikel-Re-Run):** Claude wählt aus dem Artikel-Pool (Score 4+5, nach Score sortiert) die 3 wichtigsten übergreifenden **Themen der Woche**. Score-5-Artikel sind starke Kandidaten, aber keine Pflicht-Ausbreitung mehr.
- Pro Thema: Feedback-Checkboxen (auf Themen-Ebene), zwei bis drei erklärende Absätze, zusammen mit praktischem Hinweis etwa 150–200 Wörter und eine kompakte Belege-Liste der stützenden Artikel (Titel + Link + Quelle + Score + Halbsatz) – keine Volltext-Wiederholung
- Zusätzlich: Einleitung und Wochenimpuls. Verständlichkeit ist Pflicht (gleiche Regel wie Daily). Insgesamt etwa 650–800 Wörter, höchstens 900; keine dünnen Quellen künstlich auffüllen
- Issue-Titel: `KI Weekly – KW XX (YYYY-MM-DD – YYYY-MM-DD)`
- Erstellt immer ein neues Issue (kein Upsert); bei Lauf ausserhalb Sonntag wird die letzte abgeschlossene Woche berechnet (UTC-Datumslogik)
- Optionale Audio-Hörfassung wie beim Daily (`OPENAI_API_KEY` nötig), 🎧-Link im Issue-Body

## Abdeckungs-Abgleich (Roadmap Phase 13, Baustein A)

- `scripts/coverage-check.js` (Workflow `coverage-check.yml`, sonntags 09:00 UTC) prüft, ob die wichtigsten KI-Meldungen einer Woche im Daily waren. Referenz: die Wochenrückblicke aus den offiziellen Feeds von Latent Space (AINews, täglich) und Last Week in AI (wöchentlich). Techmeme ist bewusst nicht dabei (nur Überschriften mit Drittlinks, Nutzung ungeklärt), The Decoder auch nicht (selbst Ingest-Quelle, also zirkulär). Geprüft wird die Woche, die vor 7 Tagen oder früher endete, weil Last Week in AI erst dienstags danach erscheint (`defaultWeek`); Handlauf mit `--from`/`--to`.
- `lib/coverage.js`: Claude Sonnet zieht die Meldungen aus den Beiträgen (`wichtigkeit` hoch/mittel, Links nur wörtlich aus dem Text) und bewertet jede mit dem Leserprofil aus `lib/persona.js` (`relevanz` 1–5 plus Halbsatz). Der Massstab ist das Profil, nicht der Newsletter: Nur Meldungen ab Relevanz 4 (`RELEVANCE_MIN`) werden abgeglichen und zählen für Recall und Ziel; die übrigen stehen eingeklappt als «Für das Profil nicht relevant» im Bericht. Zuordnung zu den Artikeln der Woche (SQLite `articles`/`scores`/`issue_articles`, lokal `--dir` mit den JSON-Artefakten): zuerst URL (`urlKey`), dann strenge Titelähnlichkeit, dann Claude auf einer Vorauswahl der 15 ähnlichsten Titel je Meldung. Stufe 2: Jede Meldung, die danach nicht als veröffentlicht gilt, wird zusätzlich gegen alle veröffentlichten Artikel der Woche geprüft, weil dieselbe Geschichte oft unter anderer URL im Daily steht (z. B. über The Batch statt Latent Space). Erfundene Nummern fallen weg.
- Ursache je Lücke: `quellenluecke` (nie gelesen), `scoring` (gelesen, Score unter 4 oder ohne Bewertung), `auswahl` (Score 4 oder höher, nicht im Daily). Der Bericht nennt zur Zuordnung Artikel, Score und Begründung.
- Ausgabe: Issue «Abdeckung KW xx (von – bis)» mit Label `coverage-report` (Rerun aktualisiert das Issue); Verlauf in `assets/coverage.json` (letzte 52 Wochen), von `export-stats.js` als `coverage` in `assets/stats.json` übernommen und auf der Stats-Seite als Tabelle gezeigt. Kennzahlen: Recall (im Daily) und Gelesen (Pipeline hat einen Artikel gesehen), je für die profilrelevanten Meldungen und davon «hoch». Ziel: Recall mindestens 80 %. Kosten rund 0.10 USD pro Woche (Ziel unter 0.30).
- Keine Referenz-Beiträge, keine extrahierten Meldungen oder keine Pipeline-Artikel im Zeitraum brechen den Lauf mit Fehler ab, statt einen leeren Bericht zu veröffentlichen.

## Feedback-Loop & Statistik

- **`feedback-loop.yml`** (sonntags 10:00 UTC): führt `scripts/promote-feedback.js` aus, committet Goldstandard-Wachstum (der Push triggert `eval.yml` via Pfad-Trigger) und schreibt die Quellen-Feedback-Statistik (`scripts/feedback-stats.js`) in die Job-Summary. Eval-Regression (MAE > 1.5) öffnet automatisch ein `eval-regression`-Issue.
- **Stats-Seite:** Der Daily-Lauf exportiert `usage_log`/`adapter_health` via `scripts/export-stats.js` nach `assets/stats.json` (auto-committet); `scripts/build-archive.js` rendert daraus `stats.html` im Pages-Archiv (Kosten/Tag, Cache-Hit-Rate, Quellen, Adapter-Health).
- **Embeddings-Dedup-Eval** (`evals/embedding_dedup_eval.js`): manuelles A/B-Experiment Heuristik vs. Embeddings, siehe `evals/EVALS.md`.

## Schedule

**Daily:** 05:30 UTC täglich (`daily-news.yml`), Wochenende eingeschlossen.
**Weekly:** 08:00 UTC sonntags (`weekly-digest.yml`), nach dem Daily.
**Abdeckung:** 09:00 UTC sonntags (`coverage-check.yml`), nach dem Weekly.
**Feedback-Loop:** 10:00 UTC sonntags (`feedback-loop.yml`), nach dem Abdeckungs-Abgleich.
**Tests:** `test.yml` führt bei jedem Push/PR zuerst ESLint (`npm run lint`, `eslint.config.js`, nur `js/recommended`, blockierend) und dann die Tests mit Abdeckungsbericht aus (`npm run test:coverage`, `node --test --experimental-test-coverage`; CI auf Node 26). Lokal: `npm test`. `semgrep.yml` prüft bei Push/PR, vorerst nur als Warnung; `injection.yml` (Prompt-Injection-Eval mit promptfoo) läuft nur manuell.
**Archiv:** `publish-archive.yml` nach jedem erfolgreichen Daily/Weekly, Rückfall täglich 09:00 UTC.

Das Laufdatum kommt in GitHub Actions aus `RUN_DATE=YYYY-MM-DD`. Lokal wird das aktuelle UTC-Datum verwendet. Die Pipeline fällt bewusst nicht auf alte `articles-*` oder `scored-*` Dateien zurück, damit kein Daily-Issue aus veralteten Daten entsteht.

## Dokumentations-Pflicht nach jeder Änderung

Nach jeder Session, die Code oder Konfiguration ändert: `.context/doc-check.md` vollständig abarbeiten, bevor „alles aktualisiert" gesagt wird. Diese Checkliste definiert für jede Doku-Datei, welche Fakten mit dem Code übereinstimmen müssen.

## Redaktioneller Massstab (2026-10-08)

Daily: normalerweise 150–220 Wörter je Artikel, höchstens 300, drei Blöcke mit praktischem Hinweis. Die Nachricht muss ohne Nachlesen verständlich sein. Keine Pflichtübung, kein Entwickler-Setup. Überblick erst nach der finalen Qualitätsprüfung. `lib/editorial.js` enthält Auswahl, Längen-/Strukturprüfung und Review-Abdeckung. `scripts/refresh-issue-audio.js` vertont bestehende Dailys/Weeklys erneut; `audio-backfill.yml` akzeptiert dafür kommagetrennte `issue_numbers`. HTTP respektiert Feed-Zeichensätze (z.B. Golem ISO-8859-1) und dekodiert vollständige Buffer. Volltext-Puffer bis 8000 Zeichen; Consent-Seiten bleiben ungeeignete Quellen.

Strukturierte API-Antworten: `strict: true` mit API-kompatibler Schema-Kopie; vollständige Constraints bleiben clientseitig geprüft. Ein Wiederholungsversuch bei ungültiger Struktur, dann Abbruch. `eval.yml` installiert jetzt die für diese Prüfung benötigten Abhängigkeiten.

CI-Relevanztest: `evals/pm-baseline.json` enthält 27 Referenzfälle (25 redaktionell, 2 aus Nils' Häkchen vom 24.11.2026). Historische 38 Nutzerlabels bleiben unverändert und separat prüfbar. Reports kennzeichnen Datensatz und Herkunft.
