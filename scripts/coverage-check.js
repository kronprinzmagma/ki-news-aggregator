#!/usr/bin/env node
/**
 * Wöchentlicher Abdeckungs-Abgleich (Roadmap Phase 13, Baustein A).
 *
 * Holt die Wochenrückblicke (Latent Space AINews, Last Week in AI), zieht die
 * Meldungen der Woche heraus, gleicht sie mit den Artikeln der Pipeline ab und
 * nennt für jede Lücke die Ursache (Quelle fehlt / Score unter 4 / nicht
 * ausgewählt). Ergebnis: Issue «Abdeckung KW xx», Verlauf in assets/coverage.json.
 *
 * Verwendung:
 *   node scripts/coverage-check.js                       Standardwoche, Daten aus ki-news.db, Issue anlegen
 *   node scripts/coverage-check.js --from 2026-11-24 --to 2026-11-30
 *   node scripts/coverage-check.js --dir <ordner> --dry-run --out bericht.md
 *       --dir      Tagesläufe als JSON-Dateien statt SQLite (lokaler Probelauf)
 *       --dry-run  kein Issue, kein Verlauf; Bericht auf stdout
 *       --env      Pfad zu einer .env-Datei (Standard: ./.env)
 */

import fs from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadEnv, requireEnv } from '../lib/env.js';
import { getUsageSummary } from '../lib/claude.js';
import { githubRequest, ghPath } from '../lib/github.js';
import { todayString } from '../lib/date.js';
import { articlesForCoverage, closeStore } from '../lib/store.js';
import { httpGet } from '../adapters/_base.js';
import {
  REFERENCE_FEEDS, COVERAGE_WINDOWS, defaultWeek, weekFor, parseFeedPosts, selectReferencePosts,
  extractReferenceNews, splitByRelevance, loadWeekFromDir, matchCoverage, summarize, renderReport, historyEntry,
} from '../lib/coverage.js';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HISTORY_FILE = path.join(REPO_ROOT, 'assets', 'coverage.json');
const HISTORY_KEEP = 52;
const LABEL = 'coverage-report';

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--dry-run') args.dryRun = true;
    else if (['--from', '--to', '--dir', '--out', '--env'].includes(a)) args[a.slice(2)] = argv[++i];
    else throw new Error(`Unbekannte Option: ${a}`);
  }
  for (const k of ['from', 'to']) {
    if (args[k] && !/^\d{4}-\d{2}-\d{2}$/.test(args[k])) throw new Error(`--${k} erwartet YYYY-MM-DD`);
  }
  if (!!args.from !== !!args.to) throw new Error('--from und --to nur zusammen');
  return args;
}

async function fetchReferencePosts(week) {
  const posts = [];
  for (const feed of REFERENCE_FEEDS) {
    try {
      const xml = await httpGet(feed.url, { timeoutMs: 30_000, maxResponseBytes: 8_000_000 });
      const found = selectReferencePosts(parseFeedPosts(xml), feed, week);
      console.log(`[coverage] ${feed.name}: ${found.length} Beitrag/Beiträge im Zeitraum`);
      posts.push(...found);
    } catch (err) {
      // Ein ausgefallener Feed schwächt die Referenz, bricht den Bericht aber nicht ab.
      console.warn(`[coverage] ${feed.name} nicht abrufbar: ${err.message}`);
    }
  }
  return posts;
}

async function updateHistory(entry) {
  let data = { history: [] };
  try { data = JSON.parse(await fs.readFile(HISTORY_FILE, 'utf-8')); } catch { /* erste Ausführung */ }
  const history = (data.history || []).filter(h => h.from !== entry.from);
  history.push(entry);
  history.sort((a, b) => a.from.localeCompare(b.from));
  await fs.mkdir(path.dirname(HISTORY_FILE), { recursive: true });
  await fs.writeFile(HISTORY_FILE, JSON.stringify({ updated_at: new Date().toISOString(), history: history.slice(-HISTORY_KEEP) }, null, 2) + '\n', 'utf-8');
}

/** Legt das Issue an oder aktualisiert es, wenn der Titel schon existiert (Rerun). */
async function publishIssue(token, title, body) {
  const list = await githubRequest(token, 'GET', ghPath.issues(`?state=all&labels=${LABEL}&per_page=30`));
  if (list.status === 200) {
    const existing = JSON.parse(list.body).find(i => !i.pull_request && i.title === title);
    if (existing) {
      const res = await githubRequest(token, 'PATCH', ghPath.issue(existing.number), { body });
      if (res.status !== 200) throw new Error(`Issue-Update fehlgeschlagen: HTTP ${res.status}`);
      return existing.html_url;
    }
  }
  const res = await githubRequest(token, 'POST', ghPath.issues(), { title, body, labels: [LABEL] });
  if (res.status !== 201) throw new Error(`Issue anlegen fehlgeschlagen: HTTP ${res.status} – ${res.body.slice(0, 200)}`);
  return JSON.parse(res.body).html_url;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  loadEnv(args.env || '.env');
  const week = args.from ? weekFor(args.from, args.to) : defaultWeek(todayString());
  console.log(`[coverage] KW ${week.kw}: ${week.from} bis ${week.to}`);

  const posts = await fetchReferencePosts(week);
  if (posts.length === 0) {
    console.error('[coverage] Kein Referenzbeitrag im Zeitraum – kein Bericht (Rückblicke erscheinen mit Verzug; Zeitraum prüfen).');
    process.exit(1);
  }

  const refs = await extractReferenceNews(posts, week);
  console.log(`[coverage] ${refs.length} Meldungen extrahiert`);
  if (refs.length === 0) throw new Error('Keine Meldungen extrahiert – Abbruch statt leerem Bericht.');

  const candidates = args.dir
    ? await loadWeekFromDir(path.resolve(args.dir), week)
    : articlesForCoverage(COVERAGE_WINDOWS.articles(week), COVERAGE_WINDOWS.published(week));
  closeStore();
  console.log(`[coverage] ${candidates.length} Artikel der Pipeline im Zeitraum`);
  if (candidates.length === 0) throw new Error('Keine Pipeline-Artikel im Zeitraum – Datenquelle prüfen (DB-Cache oder --dir).');

  // Nur Meldungen, die nach dem Leserprofil zählen, werden abgeglichen und gezählt.
  const { relevant, ausserhalb } = splitByRelevance(refs);
  console.log(`[coverage] ${relevant.length} relevant fürs Profil, ${ausserhalb.length} nicht`);
  const rows = await matchCoverage(relevant, candidates);
  const summary = summarize(rows, ausserhalb);
  const usd = getUsageSummary().totals.usd;
  const report = renderReport({ week, rows, summary, posts, ausserhalb, usd });
  console.log(`[coverage] Recall ${summary.recall} % (hoch: ${summary.recall_hoch} %), gelesen ${summary.gelesen} %, Kosten ${usd.toFixed(3)} USD`);

  if (args.out) await fs.writeFile(args.out, report + '\n', 'utf-8');
  if (args.dryRun) { if (!args.out) console.log('\n' + report); return; }

  await updateHistory(historyEntry({ week, summary, usd }));
  const title = `Abdeckung KW ${week.kw} (${week.from} – ${week.to})`;
  const url = await publishIssue(requireEnv('GH_PAT'), title, report);
  console.log(`[coverage] ${url}`);
}

main().catch(err => {
  console.error(`[coverage] Fehler: ${err.message}`);
  process.exit(1);
});
