# SPEC: Review-Routine für laufende Qualitätsverbesserung der KI News

Stand: 2026-12-04 · Status: freigegebene Richtung, Umsetzung Baustein für Baustein als eigene PRs. Planung im bestehenden `ROADMAP.md` (Phase 13), nicht in GSD: Das Repo hat schon Roadmap, `.context/` und Doku-Checkliste; ein zweites Planungssystem (`.planning/`) würde doppelt geführt.

## Ziel (Nils, 2026-12-04)

1. **Abdeckung:** Die wichtigsten KI-News der Woche sind im Daily.
2. **Aufbereitung:** Die Texte sind sauber: quellentreu, verständlich, ohne Stilfehler.
3. **Relevanz:** Für eine PO/PM ist klar, warum die Nachricht zählt.

Die Routine soll jede Woche zeigen, wo die Pipeline gegen diese drei Ziele verliert, und daraus Verbesserungen ableiten, die Nils freigibt. Nichts wird automatisch am Prompt geändert.

## Ausgangslage (belegt)

- Daily 25.–30.11.2026: alle Läufe grün, 0.29–0.42 USD/Tag, Texte gut. Artikelzahl schwankt 1–5. Am 26.11. abgelehnte Artikel erschienen am 29.11. (behoben in #326).
- Abdeckungsabgleich 24.–30.11.: grosse Modell-/Produktmeldungen fast vollständig drin. Lücken: Anbieter-Release-Notes und Google Workspace (Quellen fehlten, ergänzt in #328), drei Score-4-Artikel nicht ausgewählt, Regulierung mit Produktfolge kaum vorhanden.
- Feedback-Kästchen: seit 24.11. kein Häkchen. Der bestehende Feedback-Loop (`feedback-loop.yml`, `promote-feedback.js`) bekommt kaum Signal.
- Judge (Review in `deliver.js`): 6 Kriterien auf Skala 1–5, Schwelle 4. Urteile schwanken über Tage für denselben Artikel.
- Evals: `pm-baseline.json` (27 Fälle, teils im Prompt, also nicht unabhängig), `goldstandard.json` (38 alte Labels), Deliver-Eval nur lokal, Injection-Eval manuell.

## Referenzen (Recherche 2026-12-04)

- Hamel Husain, «Using LLM-as-a-Judge» (hamel.dev/blog/posts/llm-judge): eine Fachperson gibt Pass/Fail plus kurze Kritik; Kritiken werden Few-Shot-Beispiele für den Judge; keine 1–5-Skalen; Fehlerarten per Open Coding über ~30 echte Ausgaben; Judge-Treffer für «gut» und «schlecht» getrennt messen.
- Eugene Yan, «LLM Evaluators» (eugeneyan.com/writing/llm-evaluators): binär für objektive Kriterien (Quellentreue), paarweiser Vergleich für subjektive; Cohens Kappa statt Prozent-Übereinstimmung; Reihenfolge bei Paarvergleichen tauschen.
- Shankar u. a., «Who Validates the Validators» (arXiv 2404.12272): Kriterien verschieben sich beim Bewerten (criteria drift); Kriterien iterativ schärfen.
- Langfuse-Eval-Setup (Anbieterblog): Produktionsfehler werden Datensatzfälle und Regressionstests; Stichproben-Review.
- GEPA/DSPy (arXiv 2507.19457): automatische Prompt-Optimierung erst ab genügend getrennten Testfällen sinnvoll; bei < 100 Fällen hohe Überanpassungsgefahr. Zurückgestellt.

## Bausteine

### A. Abdeckungs-Abgleich (Ziel 1)
- Wöchentlicher Job: Referenzliste der Top-KI-Meldungen der Woche (Kandidaten: Wochenrückblick-Feeds wie Last Week in AI, Latent Space AINews, The Decoder; Techmeme nur nach Prüfung von Zugang und Lizenz) gegen `articles-*.json` und Issues der Woche.
- Abgleich per `normalizeUrl` plus Titel-/Themenähnlichkeit (Claude als Matcher, wenn URLs fehlen).
- Jede fehlende Meldung bekommt eine Ursache: (d) nie gelesen → Quellenlücke; (b) gelesen, Score < 4 → Scoring-Fall; (c) Score ≥ 4, nicht ausgewählt → Auswahl-Fall.
- Ausgabe: Abschnitt im Weekly-Issue oder eigenes Wochen-Issue «Abdeckung KW xx», Kennzahl Recall in `assets/stats.json`.

### B. Judge auf binäre Kriterien umstellen (Ziel 2 und 3)
- Je Kriterium Ja/Nein mit Begründung zuerst: belegt (Quellentreue), verständlich ohne Engineering-Wissen, PO/PM-Relevanz klar benannt, Stil-Regeln eingehalten.
- Fester Anker-Satz von 10–15 bereits beurteilten Texten; wöchentlich mitprüfen. Abweichung = Judge-Drift, nicht Textqualität.
- Randfälle mit 3 Wiederholungen; Urteil per Mehrheit.
- Messung gegen Nils' Urteile: Kappa und Trefferquote für «gut» und «schlecht» getrennt.

### C. Fehlerarten-Katalog per Open Coding (Ziel 2 und 3)
- Einmalig 30–50 echte Daily-Artikel (inkl. ausgeschlossener) durchsehen: Nils gibt Pass/Fail und einen Satz Kritik (Werkzeug: vorhandene `evals/review-ui/` ausbauen).
- Kritiken gruppieren → Fehlerarten-Katalog in `evals/` mit Beispiel je Art.
- Jeder Fehler wird ein Regressionsfall (Deliver-Eval) und, wo deterministisch prüfbar, eine Regel in `inspectWriteup`.

### D. Feedback mit wenig Aufwand (alle Ziele)
- Im Weekly-Issue eine Zwei-Minuten-Frage: wertvollster Artikel, überflüssigster Artikel, was hat gefehlt (Freitext).
- Auswertung fliesst in A (fehlende News), C (Kritik) und Goldstandard.
- Prüfen: Abrufzahlen der Audio-Assets als implizites Signal.

### E. Wochenbericht und Vorschläge (Kreislauf)
- Sonntags nach Weekly: Bericht mit Recall, Judge-Drift, häufigste Fehlerarten, Auswahl-Fälle.
- Claude schlägt daraus höchstens drei Änderungen als PR vor (Prompt, Quelle, Regel), jeweils mit Eval-Lauf vorher/nachher. Nils merged oder verwirft. (Erfüllt den offenen ROADMAP-Punkt «PR-Mechanismus» aus Phase 5.)

## Reihenfolge (Vorschlag)

1. A Abdeckungs-Abgleich (grösster Nutzen, wenig Code, trennt Quellen- von Scoring-Problemen)
2. C Open Coding und Fehlerarten-Katalog (braucht Nils' Zeit: ca. 1 h)
3. B Binärer Judge mit Anker-Satz und Drift-Messung
4. D Wochenfrage im Weekly
5. E Wochenbericht mit PR-Vorschlägen
6. Später: GEPA für den Scoring-Prompt, wenn ≥ 60 unabhängige Labels mit Testsplit existieren

## Grenzen und Kosten

- Zusatzkosten Ziel: < 0.50 USD pro Woche (Abgleich, Anker-Satz, Bericht).
- Keine automatische Übernahme von Prompt-Änderungen; Modellwechsel weiter nur nach Vergleichslauf.
- Referenzquellen sind selbst unvollständig; Recall ist eine Schätzung.

## Erfolgskriterien

- Recall gegen Referenzliste ≥ 80 % der als wichtig eingestuften Meldungen, Ursache jeder Lücke benannt.
- Judge-Übereinstimmung mit Nils: Kappa ≥ 0.6 auf dem Testsatz; Anker-Satz-Abweichung ≤ 1 von 15 pro Woche.
- Fehlerarten aus dem Katalog nehmen über 4 Wochen ab (Zählung im Wochenbericht).
- Nils' Aufwand ≤ 5 Minuten pro Woche nach der einmaligen Open-Coding-Runde.
