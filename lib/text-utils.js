export function decodeHtmlEntities(text) {
  // &amp; MUSS als letztes ersetzt werden, sonst wird doppelt encodiertes
  // "&amp;lt;" fälschlich zu "<" decodiert (Double-Decoding).
  // fromCodePoint statt fromCharCode: Codepoints > 0xFFFF (z.B. Emoji) korrekt.
  return text
    .replace(/&nbsp;/g, ' ')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#(\d+);/g, (_, code) => safeFromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => safeFromCodePoint(parseInt(code, 16)))
    .replace(/&amp;/g, '&');
}

// String.fromCodePoint wirft RangeError bei Werten ausserhalb 0..0x10FFFF. Ein einzelnes
// kaputtes Entity in einem Feed darf nicht die ganze Quelle kippen: ungueltige Codepoints
// (0, > 0x10FFFF, Surrogate 0xD800-0xDFFF) werden zu U+FFFD (Ersatzzeichen).
function safeFromCodePoint(cp) {
  if (!Number.isInteger(cp) || cp < 1 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) return '�';
  return String.fromCodePoint(cp);
}

export function stripTags(html) {
  return decodeHtmlEntities(html.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
}

export function extractCdata(str) {
  const cdata = /<!\[CDATA\[([\s\S]*?)\]\]>/.exec(str);
  return cdata ? cdata[1].trim() : str.trim();
}

export function sanitizeMarkdown(str) {
  // < zusätzlich escapen: verhindert HTML-/Kommentar-Injection ins Issue.
  // GitHub-Markdown rendert "\<" als literales "<".
  // Den Backslash selbst ebenfalls escapen: sonst macht ein "\" im Titel das
  // folgende Escape wirkungslos ("\<" würde zu "\\<" = Backslash + rohes "<").
  return (str || '').replace(/[\\`*_[\]()#><]/g, '\\$&').replace(/\n/g, ' ');
}

/**
 * Ausgabefilter fuer Modelltext, der ungeprueft ins oeffentliche Issue geht
 * (Aufbereitung, Einleitung, Weekly). Eine Prompt-Injection im Artikeltext kann
 * das Modell dazu bringen, Steuerzeichen des Issue-Formats auszugeben:
 * HTML-Kommentare (gefaelschte ki-news-meta-Marker, die Weekly und Dedup als
 * echte Artikel lesen), rohe HTML-Tags (Bilder, Links, versteckte Bloecke) und
 * Checkbox-Zeilen (verfaelschen das Feedback-Signal). Alles drei wird entfernt;
 * der sichtbare Text zwischen Tags bleibt erhalten. Checkboxen bleiben nur mit
 * keepCheckboxes (Weekly: dort gehoeren sie laut Prompt zum Format).
 */
export function stripModelMarkup(text, { keepCheckboxes = false } = {}) {
  let out = String(text ?? '');
  // Wiederholen, bis sich nichts mehr aendert: Verschachteltes wie
  // "<scr<b>ipt>" oder "<!<!---->--" ergibt nach einem Durchgang neues Markup.
  let prev;
  do {
    prev = out;
    out = out.replace(/<!--[\s\S]*?(?:-->|$)/g, '').replace(/<\/?[a-zA-Z][^<>]*>/g, '');
  } while (out !== prev);
  // Was danach noch wie ein Tag- oder Kommentaranfang aussieht (z. B. "<script"
  // ohne schliessendes ">"), wird als Entity ausgegeben. "a < b" bleibt stehen.
  out = out.replace(/<(?=[!/?a-zA-Z])/g, '&lt;');
  if (!keepCheckboxes) out = out.replace(/^[ \t]*[-*+][ \t]+\[[ xX]\].*(?:\r?\n|$)/gm, '');
  return out.replace(/\n{3,}/g, '\n\n').trim();
}

export function sanitizeUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:') return '#ungueltige-url';
    // Klammern encodieren, damit ")" nicht aus dem Markdown-Link [titel](url) ausbricht.
    return url.replace(/\(/g, '%28').replace(/\)/g, '%29');
  } catch { return '#ungueltige-url'; }
}

// Unsichtbare Zeichen, mit denen sich Anweisungen im Quelltext verstecken lassen:
// Zero-Width- und Join-Zeichen, Bidi-Steuerzeichen, weiches Trennzeichen, BOM,
// Variation Selectors und der Unicode-Tag-Block (U+E0000–U+E007F).
const UNSICHTBARE_ZEICHEN = /[\u{ad}\u{180e}\u{200b}-\u{200f}\u{202a}-\u{202e}\u{2060}-\u{2064}\u{2066}-\u{206f}\u{feff}]|[\u{fe00}-\u{fe0f}]|[\u{E0000}-\u{E007F}]|[\u{E0100}-\u{E01EF}]/gu;

/**
 * Bereitet fremden Artikeltext fuer einen LLM-Prompt auf (Prompt-Injection-Schutz):
 * Unicode-Normalisierung (NFKC), unsichtbare Zeichen und Tag-Zeichen entfernen,
 * HTML-Kommentare und HTML-Tags samt Attributen (z. B. alt-Text) entfernen,
 * Markdown-Bilder (moeglicher Exfiltrationskanal) entfernen. Dadurch kann der
 * Text auch die Prompt-Tags wie </artikel_text> nicht mehr schliessen.
 */
export function sanitizeSourceText(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .replace(UNSICHTBARE_ZEICHEN, '')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    // Ein nicht geschlossenes <!-- darf den Rest des Artikeltexts nicht löschen.
    .replace(/<!--/g, ' ')
    .replace(/<\/?[a-zA-Z][^>]*>/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .trim();
}

/**
 * Schweizer Hochdeutsch: ss statt ß. Das Modell rutscht trotz Anweisung
 * gelegentlich ins deutsche ß (Überblick 2026-11-30: «heißt»).
 */
export function toSwissSpelling(text) {
  if (typeof text !== 'string') return text;
  return text.replace(/ß/g, 'ss').replace(/ẞ/g, 'SS');
}
