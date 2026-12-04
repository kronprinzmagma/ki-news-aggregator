# KI-News Aggregator

[![Tests](https://github.com/kronprinzmagma/ki-news-aggregator/actions/workflows/test.yml/badge.svg)](https://github.com/kronprinzmagma/ki-news-aggregator/actions/workflows/test.yml)
![Schedule](https://img.shields.io/badge/runs-daily%2005%3A30%20UTC-informational?style=flat)
[![Live archive](https://img.shields.io/badge/live-archive-2ea44f?style=flat)](https://kronprinzmagma.github.io/ki-news-aggregator/)

A daily AI briefing for product managers and POs who are starting to build things themselves with Claude and Claude Code. Not aimed at developers.

<!-- HERO-VISUAL — bitte hier ein Bild einfügen (stärkster visueller Hebel):
     Screenshot einer echten, gerenderten Tagesausgabe (statt nur des Links) —
     zeigt die Drei-Block-Struktur pro Artikel auf einen Blick. Für nicht-
     technische Leser das greifbarste Signal.
     1. Bild ablegen unter  docs/daily-issue-screenshot.png
     2. Folgende Zeile einkommentieren:
![Beispiel einer Tagesausgabe](docs/daily-issue-screenshot.png)
-->

---

## Who this is for

You're a senior PM or PO who's moved past just speccing things out for engineers. You're building stuff yourself, or seriously considering it. You want to know what is actually happening in AI because you are trying to figure out what to experiment with next.

Most AI newsletters assume you either work at a lab or want to fine-tune a model. The ones aimed at business audiences are all market trends and funding rounds. Neither is useful when what you actually want to know is: what just became possible, and is there something worth trying with it this weekend?

Scheduled daily at 05:30 UTC (GitHub may start later), the pipeline fetches 19 sources, scores them for relevance, and selects at most five useful articles; fewer is fine. Three blocks per article: what actually changed (no restating the headline), what it signals about where AI is heading, and a practical tip for using AI or making a decision. Each write-up normally has 150–220 words and explains the context without requiring you to open the source.

**See a real output:** [samples/example-daily.md](samples/example-daily.md): the reviewed Daily from 7 October 2026, as published on GitHub.

**Browse the full archive:** [kronprinzmagma.github.io/ki-news-aggregator](https://kronprinzmagma.github.io/ki-news-aggregator/): every daily and weekly briefing as a static site, auto-rebuilt after each run.

**Podcast subscriptions:** [Daily RSS](https://kronprinzmagma.github.io/ki-news-aggregator/feed-daily.xml) · [Weekly RSS](https://kronprinzmagma.github.io/ki-news-aggregator/feed-weekly.xml). Add the feed URL in your podcast app.

**Build-anchor catalog:** [build-anchors/](build-anchors/): practical tips and older project ideas extracted from articles, auto-committed daily. Grows into a browseable collection over time.

---

## What the write-ups look like

The briefing is in German (Swiss standard). Each article gets three blocks, normally 150–220 words in total, with a hard ceiling of 300. Simple news may be shorter; thin sources are never padded with invented detail.

The first block explains what changed, how it works, the necessary background and important limitations, factually and without hype. The second block ("Was es für die KI-Richtung heisst") explains the concrete benefit for personal AI use, users, costs, trust or media. Interpretations are cautious and distinguished from reported facts.

The third block ("Praktischer Hinweis") offers a useful perspective for personal use or a decision. A small browser/Claude comparison is suggested only when it helps; exercises and reading the source are not prerequisites for understanding the briefing.

Things that get filtered out before any of this: funding announcements, "AI is transforming industry X" pieces, and anything where the relevance only makes sense if you already have an engineering background.

---

## What the pipeline does

Three stages run sequentially:

**1. Ingest:** 19 adapters fetch RSS/Atom feeds and normalise each article into a shared schema (`titel`, `url`, `datum`, `quelle`, `rohtext`). Adapters for a16z, Heise Online, Golem and the Google Workspace blog (title only) apply keyword filters before passing articles downstream; a NewsAPI adapter exists but is currently inactive. URL deduplication runs at this stage; individual source failures do not abort the run. Full-text enrichment only runs for articles inside the three-day ingest window, with at most four concurrent requests per host and one retry on transient errors. Fetch-failure warnings are refreshed while a source remains unavailable and closed after a successful fetch; a reachable feed whose newest entry is older than 30 days gets its own `Feed veraltet` warning. Anthropic news is read from the official sitemap and article pages, The Batch from the official deeplearning.ai feed. The a16z newsletter uses its official `www.a16z.news/feed` address.

**2. Score:** Claude Haiku scores for a product owner moving towards building with AI (profile in `lib/persona.js`): models and capabilities, agent practice and evals, AI in digital products, measurable evidence, and regulation with product consequences. Topics without an AI core, gadgets, media disputes and funding news score 2 at most. Plugin versions, SDK plumbing and infrastructure without a clear personal benefit score below publication level. Shared title words no longer increase scores.

**3. Deliver:** Claude Sonnet selects at most five articles from Score ≥ 4 candidates and writes three explanatory blocks. The review receives the cleaned source text (see prompt-injection defence below) and checks relevance, technical detail, learning value, input quality, comprehension and source faithfulness. Relevance, comprehension and faithfulness must each reach 4/5, input quality must be good and issue fit strong. Texts that pass stay untouched; weak ones are rewritten and reviewed again, for at most two rounds. Missing review rows, invalid structured data and truncated API responses stop publication; weak final texts are excluded. Overview and optional audio use the final selection. Audio is hosted as a GitHub Release asset and mirrored to the podcast feed.

**Weekly:** a digest of roughly 650–800 words (at most 900), scheduled on Sundays, fetches the daily issues of the closed week and synthesises them theme-centred: Claude picks the 3 most important overarching themes of the week from the article pool (Score 4+5), each explained in roughly 150–200 words with a practical tip and a compact evidence list. Score-5 articles are strong candidates but no longer mandatory. If `OPENAI_API_KEY` is set, the weekly also gets a spoken-word version (`feed-weekly.xml`).

---

## How it runs

```
05:30 UTC daily     →  ingest.js → score.js → deliver.js → GitHub Issue
08:00 UTC Sunday    →  weekly.js → GitHub Issue
```

A Watchdog workflow (07:00 UTC) monitors the daily run and retriggers after failed publishes or other failed runs. A Close-Old-Issues workflow (07:30 UTC) archives stale issues automatically. `publish-archive.yml` rebuilds the GitHub Pages archive after each successful daily or weekly run, with a daily 09:00 UTC fallback; `coverage-check.yml` runs on Sundays at 09:00 UTC (weekly coverage check against the Latent Space AINews and Last Week in AI recaps, one issue "Abdeckung KW xx" with the cause of every gap, recall history in `assets/coverage.json`); `feedback-loop.yml` runs on Sundays at 10:00 UTC.

---

## Pipeline architecture

```mermaid
flowchart TD
    subgraph Sources["19 sources (RSS / Atom)"]
        S1["Labs and vendors<br/>Anthropic · Claude Articles · OpenAI<br/>Google Workspace (AI-filtered) · HuggingFace"]
        S2["Practitioners<br/>Willison · Latent Space · Interconnects<br/>Ahead of AI · The Batch · Last Week in AI<br/>Yannic Kilcher"]
        S3["Community<br/>Hacker News"]
        S4["Industry / Strategy<br/>The Verge (AI) · Ben Evans<br/>a16z (AI-filtered) · Heise (AI-filtered)<br/>Golem (AI-filtered) · The Decoder"]
    end

    Ingest["ingest.js<br/>19 adapters · shared schema<br/>URL dedup · SSRF-protected fetch"]
    Pre["Pre-filter without LLM<br/>cross-day dedup (7 days)<br/>deterministic pre-score"]
    Score["score.js<br/>Claude Haiku 5.5 · batch or parallel<br/>event dedup"]
    Filter{"Score ≥ 4?"}
    XDay["Cross-day dedup again<br/>URL + title similarity"]
    Select["Editorial selection<br/>at most 5 useful stories"]
    Write["deliver.js<br/>Claude Sonnet 5.5<br/>3-block format per article"]
    Review["Review loop<br/>5 scores + input quality + issue fit<br/>→ rewrite if weak"]
    Issue["GitHub Issue<br/>'KI Daily – YYYY-MM-DD'"]
    Archive["GitHub Pages archive<br/>stats page · RSS feeds"]
    Audio["Audio version (optional)<br/>gpt-realtime-2.1-mini · GitHub Release"]
    Feedback["Feedback checkboxes<br/>→ gold standard (weekly)"]
    Store[("SQLite<br/>articles · usage · adapter health")]
    Weekly["weekly.js<br/>Sunday synthesis<br/>from the week's daily issues"]

    Sources --> Ingest --> Pre --> Score --> Filter
    Filter -- yes --> XDay --> Select --> Write --> Review --> Issue
    Filter -- no --> Store
    Issue --> Store
    Issue --> Archive
    Issue --> Audio --> Archive
        Issue --> Feedback -.calibration check.-> Score
    Issue -.closed week.-> Weekly --> Issue
```

---

## Why these 19 sources (and not 50)

Most aggregators in this space sell source count as a feature. This one deliberately stays small and asymmetric. Each source earns its slot by covering a specific angle for a single reader: a senior PM moving towards hands-on AI building.

| Layer | Sources | Why this slot exists |
|---|---|---|
| **Labs and vendors** | Anthropic, Claude Articles, OpenAI, Google Workspace Updates (AI-filtered), Hugging Face | First-party capability shifts and product updates. Anything filtered through a third party loses context. |
| **Practitioners** | Simon Willison, Latent Space, Interconnects (Nathan Lambert), Ahead of AI (Sebastian Raschka), The Batch, Last Week in AI, Yannic Kilcher | People who *build* with the models and explain trade-offs. Highest signal-to-noise on what actually works. |
| **Community** | Hacker News (front + Show HN, depriorised) | Captures release reactions and tooling discoveries the curated sources miss. Show HN is explicitly downscored to filter self-promotion. |
| **Industry + strategy** | The Verge (AI section), Ben Evans, a16z (AI-filtered), Heise (AI-filtered, DACH lens), Golem (AI-filtered, DACH lens with developer focus), The Decoder (German-language, AI only) | Market and adoption context, kept separate from labs and practitioners so it does not dominate. |

Sources that were considered and rejected:
- **Claude app release notes (Help Center)**: no feed found, and third-party scraper feeds are not used.
- **Claude Platform release notes and Claude Code changelog**: official feeds exist, but they are API and version changelogs. Platform entries also differ only in the URL fragment, which URL deduplication drops.
- **Generic tech news** (TechCrunch, The Verge, Wired AI sections): high volume, low signal density. Marketing rewrites of press releases.
- **Pure paper feeds** (arXiv direct, papers-with-code firehose): too much noise without a practitioner-side filter. Curated practitioner sources catch the relevant papers anyway.
- **Twitter/X scraping**: operationally hostile, terms-of-service grey zone, signal is already redistributed by the curated practitioners.
- **VC newsletters**: funding announcements are explicitly down-scored in the relevance rubric.

The aggregator scores everything that comes in. A source that consistently drops below score 4 is a candidate for removal, not a reason to add three more sources to compensate.

---

## Engineering notes

**Structured LLM output via tool-use.** The scoring stage and the review pass use Anthropic's structured-output pattern: the model is forced to call a named tool (`submit_score`, `submit_review`) whose `input_schema` defines the exact return shape. No regex JSON-strip, no parse fallback: strict tool use constrains field types and the client validates the full JSON schema and rejects truncated responses. Downstream JSON files are still validated against Zod schemas in `lib/schema.js` as a second defence at the file-IO boundary.

**Prompt-injection defence.** Article text is untrusted input that ends up in a public issue. Before scoring, selection, write-up and review, `sanitizeSourceText` normalises it (NFKC) and strips zero-width, bidi and tag characters, HTML comments, tags with attributes and Markdown images. The write-up prompt separates data from instructions and repeats the instructions after the data; `cleanWriteup` validates the output before publication and drops an article whose write-up lost its required structure; `stripModelMarkup` removes HTML comments (a forged `ki-news-meta` marker would otherwise be read as a real article by the weekly digest and the cross-day dedup), raw HTML tags and checkbox lines from the write-ups, the overview and the weekly digest. A promptfoo red-team eval with fixed injection cases (`evals/redteam/`, workflow `injection.yml`) runs through the same production path.

**Cheap model for scoring.** Scoring runs on Claude Haiku; only the per-article content varies across calls. The system prompt is marked as an Anthropic `cache_control: ephemeral` prefix, but at about 1,000 tokens it stays below Haiku's cache minimum, so the saving comes from the model choice (the code comment estimates about CHF 5 a month instead of about CHF 20 with Sonnet).

**Rate limiting and retry.** The scoring stage caps at 5 parallel Claude API requests. 429 responses trigger exponential backoff via a shared retry wrapper in `lib/claude.js`. Retry logic is centralised and not duplicated across callers.

**Cross-day deduplication via SQLite.** `better-sqlite3` backs a local `ki-news.db`. Articles published in a GitHub Issue are recorded in `issue_articles`; the deliver stage queries the last 7 days before selection. Title similarity (≥ 3 shared keywords, computed by `lib/topic-overlap.js`) catches repackaged articles that share no URL. Lookback window and threshold are configurable in `lib/config.js`.

**Topic-based deduplication within a day.** `lib/topic-overlap.js` implements a shared-token heuristic to detect thematically overlapping articles on the same day. When two articles cover the same topic, only the higher-scoring one proceeds; on a tie, a lab-side source wins: of the 15 sources these are Anthropic, Latent Space and Simon Willison (`LAB_QUELLEN` in `lib/config.js` also lists OpenAI and DeepMind, which have no adapter).

**Versioned metadata in GitHub Issues.** Each article block in a published issue contains an HTML comment marker `<!-- ki-news-meta: {...} -->` with structured metadata (url, score, source, date). The weekly digest and cross-day dedup read from these markers; a regex fallback handles issues predating the marker format.

**SSRF protection.** All outbound HTTP in `lib/http.js` resolves HTTPS targets before connecting, rejects private/reserved IPv4 and IPv6 addresses, pins the approved lookup into the request, and repeats the check on redirects. Adapters cannot be pointed at internal network addresses.

**Adapter base class.** `adapters/_base.js` provides HTTP fetch, RSS/Atom parsing, content extraction, and enrichment. The main text of a page is extracted with the `defuddle` library (`lib/readable.js`, no network access of its own, so every fetch still goes through the SSRF guard), with the project's own patterns as fallback; on 39 pages that previously yielded under 300 characters, short extractions dropped from 19 to 4. Source-specific adapters extend this base; adding a new source requires only the feed URL and any source-specific filter logic.

**Shared config layer.** Model names, score thresholds and dedup parameters are defined once in `lib/config.js`; concurrency limits and the article age limit sit next to the stage that uses them (`score.js`, `deliver.js`, `ingest.js`).

**Cost tracking with cache visibility.** Every Claude API call is accumulated in `lib/claude.js` with full breakdown (input / output / `cache_read_input_tokens` / `cache_creation_input_tokens`), priced against current Anthropic rates and written to a `usage_log` table in SQLite per run. The per-run total, including the cache hit rate, is logged to the console at the end of each stage and persisted in `run-summary-*.json` for the deliver stage. Makes both cost regressions and cache invalidation visible.

**Banned-phrases enforcement.** The deliver prompt explicitly forbids a short list of templates ("Build-vs-Buy verschiebt sich", "Effizienz wird zur Differenzierung", "der Engpass verschiebt sich") and marketing anglicisms ("Headroom", "Harness", "Mikroturn", "class-leading"). These are detected post-rewrite with a regex check in `lib/text-quality.js` and persisted into `run-summary-*.json`. Every template that still lands in an issue is logged, so style drift is visible.

**Self-critique visible in the output.** The review loop (a second Claude pass that scores each writeup on five dimensions plus input quality and issue fit, and asks for a rewrite if faithfulness or `comprehension_nontechnical` is below 4 or the issue fit is not strong) used to live only in the run-summary JSON. It now surfaces in each daily issue as a `<details>` footer: rewrite count, banned-phrase count, top process recommendations. Showing the self-critique is more honest than hiding it.

**Practical tips as a growing catalog.** The third block of each writeup is a *practical tip* for your own use: where it helps, a small comparison or experiment in the browser or in Claude that takes 10–30 minutes (older issues carried evening build projects instead). `lib/build-anchors.js` extracts each block into a separate `build-anchors/YYYY-MM-DD-slug.md` with frontmatter, auto-committed by the daily workflow; the folder keeps its historical name so existing links still work. See [build-anchors/](build-anchors/).

**Adapter health monitoring.** Every ingest run records per-adapter stats (articles fetched, truncated count, error message) into an `adapter_health` table. The daily workflow restores and saves the SQLite run history between GitHub Actions runs, so three consecutive zero-article runs can file an idempotent `adapter-stale` issue. Catches silent feed breakage (URL moved, format changed, filter too strict) before it shows up as a thin daily issue.

**Static archive via GitHub Pages.** `scripts/build-archive.js` fetches all daily and weekly issues via the GitHub API (with pre-rendered HTML body) and generates a polished landing site. Auto-rebuilt after each daily/weekly run by `publish-archive.yml`. Live: [kronprinzmagma.github.io/ki-news-aggregator](https://kronprinzmagma.github.io/ki-news-aggregator/).

**Audio version as a private podcast (optional).** When `OPENAI_API_KEY` is set, the deliver stage turns the finished daily into a spoken-word episode: `claude-sonnet-5-5` rewrites the issue text into a clean speaking script (no markdown, no URLs, intro with AI disclaimer), `gpt-realtime-2.1-mini` reads it aloud via the Realtime API (`lib/tts.js` splits long scripts, checks each transcript against the script and encodes MP3 with the LAME encoder; `gpt-4o-mini-tts` is retired on 2027-01-06), and the file is uploaded as an asset of a rolling GitHub Release (`lib/audio.js`, `lib/github.js`). The archive build then generates podcast RSS feeds (`feed-daily.xml`, `feed-weekly.xml`; the weekly digest gets its own spoken-word version) with channel artwork (`cover.png`, generated by `scripts/make-cover.js`) and embeds an audio player on each daily and weekly page. Subscribe in any podcast app so the morning briefing lands in the slot that actually gets through. Fully optional and fault-tolerant: without the key, or on any error, the daily run behaves exactly as before. ~$0.05–0.15/day. Voice is configurable in `lib/config.js` (`AUDIO_*`, default `cedar`).

**Deterministic pre-filter + cross-day pre-dedup.** Before any article reaches the LLM, two cheap filters run: `lib/cross-day-dedup.js` drops articles that were already published in the last 7 daily issues (URL or title similarity), and a deterministic auto-score sets `score=2` for sources/formats that are structurally weak (`hackernews-show`, articles with `truncated=true`). On a typical run this drops ~60% of articles before the LLM ever sees them. These articles would have been filtered out downstream anyway, so this only saves cost.

**Anthropic Batch API for scoring (50% cost reduction).** `lib/claude.js` exposes a `claudeBatch()` helper that submits all remaining score calls in one batch, polls until done, and parses the JSONL results. Async (typically <30 min), perfectly fine for a daily cron with no SLA. Cost tracking respects the 50% discount automatically. Together with the pre-filters: score-stage cost dropped from ~$0.23 to ~$0.05 per run (-78%).

**Automated feedback loop into the gold standard.** Every article in the daily issue has four checkboxes (`Besonders wertvoll`, `Später weiterverfolgen`, `Zu kompliziert erklärt`, `Thema nicht relevant`). `scripts/promote-feedback.js` reads them across all issues and applies the promotion logic: `wertvoll AND NOT irrelevant → human_score=5` (a simultaneous `zu kompliziert` no longer blocks promotion; it is recorded as a `poor_writeup` flag for the deliver stage instead); `irrelevant AND NOT wertvoll → human_score=1`. A weekly workflow (`feedback-loop.yml`, Sundays 10:00 UTC) runs the promotion, commits goldstandard growth (which auto-triggers the scoring eval via path trigger), and posts a per-source feedback statistic (`scripts/feedback-stats.js`) into the job summary. An eval regression (MAE > 1.5) automatically opens an `eval-regression` issue.

**Pipeline statistics page.** The daily run exports aggregated `usage_log`/`adapter_health` data to `assets/stats.json` (`scripts/export-stats.js`, auto-committed); the archive build renders it as a stats page at `/stats.html` (cost per day, cache hit rate, articles per source, adapter health).

---

## Repository layout

```
ingest.js              — Stage 1: fetch and normalise articles
score.js               — Stage 2: relevance scoring via Claude Haiku
deliver.js             — Stage 3: write-up, review loop, GitHub Issue
weekly.js              — Sunday synthesis digest
adapters/              — One adapter per source (20 source files + _base.js;
                         19 wired into ingest.js, newsapi.js inactive)
lib/                   — Shared modules: claude, github, http, store,
                         schema, config, topic-overlap, issue-format, …
.github/workflows/     — daily-news.yml, weekly-digest.yml, watchdog,
                         close-old-issues, eval.yml, publish-archive.yml,
                         test.yml (ESLint + tests with coverage),
                         feedback-loop.yml, coverage-check.yml, audio-backfill.yml,
                         embedding-dedup-eval.yml, injection.yml (manual),
                         semgrep.yml (warning only)
scripts/               — Archive build, stats export, feedback promotion,
                         audio refresh, cover generation
evals/                 — Scoring, deliver and injection evals, review UI
test/                  — node:test suite (`npm test`; CI: `npm run lint`
                         and `npm run test:coverage`)
```

**Environment variables** (in addition to the secrets listed below): `KI_NEWS_DB` overrides the SQLite path, `PAGES_URL` overrides the GitHub-Pages base URL for feeds (custom domain), `SCORE_USE_BATCH=false` switches scoring to synchronous calls, `RUN_DATE=YYYY-MM-DD` backdates a run, `NEWSAPI_KEY` is read only by the inactive NewsAPI adapter, `KI_NEWS_SCORE_MODEL` / `KI_NEWS_DELIVER_MODEL` override the models for eval comparison runs, `LAME_PATH` / `FFMPEG_PATH` point to the audio encoders.

---

## Stack

Node.js (ESM, no framework; CI on Node 26) · Claude API (Haiku 5.5 + Sonnet 5.5, structured outputs via tool-use) · OpenAI Realtime API (`gpt-realtime-2.1-mini`, optional audio) + LAME · `defuddle` + `linkedom` · `better-sqlite3` · Zod · promptfoo (injection eval) · Semgrep (CI) · GitHub Actions · GitHub Issues + Releases API

---

## Run your own instance

The whole pipeline is repo-agnostic. `REPO_OWNER`/`REPO_NAME` derive from the standard `GITHUB_REPOSITORY` env var that GitHub Actions sets automatically, so a fork works without code changes.

**Five steps to your own daily KI briefing:**

1. **Fork this repo** to your own account.
2. **Add repository secrets** under *Settings → Secrets and variables → Actions*:
   - `ANTHROPIC_API_KEY`: your Anthropic API key
   - `GH_PAT`: a personal access token with `repo` scope (used to create/update issues and upload audio release assets; the default `GITHUB_TOKEN` doesn't have enough permissions for cross-workflow issue access)
   - `OPENAI_API_KEY` *(optional)*: enables the audio podcast version. Leave it unset and everything else works unchanged.
3. **Enable GitHub Pages**: *Settings → Pages → Source: GitHub Actions*. The static archive site builds automatically after each daily run.
4. **Enable workflow runs**: *Actions* tab → enable workflows for the fork.
5. **Trigger the first run manually**: *Actions → Daily KI-News → Run workflow*. Subsequent runs happen automatically at 05:30 UTC daily.

**Customise the editorial direction:**
- `lib/scoring.js` `SCORE_SYSTEM`: what you find relevant (default: senior PM/PO moving towards AI builder)
- `deliver.js` `WRITING_RULES` / `ARTIKEL_PROMPT`: the writing style and three-block structure; `lib/editorial.js` `WRITEUP_BLOCKS`: the word budget per block
- `ingest.js` `ADAPTERS` array: which 19 sources to fetch (or replace them entirely)
- `lib/config.js`: score thresholds, dedup parameters, model choice

**Cost budget:** ~CHF 8/month at the default settings (Haiku for scoring with Batch API, Sonnet for writing). Toggle off Batch API with `SCORE_USE_BATCH=false` if you need synchronous behaviour.

---

## License

MIT.
