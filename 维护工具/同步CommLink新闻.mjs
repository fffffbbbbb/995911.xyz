import { writeFile, mkdir, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { createHash } from 'node:crypto';

const SOURCE_URL = 'https://robertsspaceindustries.com/en/comm-link';
const OUTPUT_PATH = resolve('脚本/数据/CommLink最新新闻.json');
const MAX_ENTRIES = 3;
const sourceHash = (value) => createHash('sha256').update(String(value ?? ''), 'utf8').digest('hex');

function decodeHtml(value) {
  return value
    .replace(/&#x([\da-f]+);?/gi, (_, hex) => String.fromCodePoint(Number.parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_, decimal) => String.fromCodePoint(Number.parseInt(decimal, 10)))
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>');
}

function textContent(html) {
  return decodeHtml(html.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim());
}

function stablePublishDate(label, now = new Date()) {
  const relative = label.match(/\b(\d+)\s+(minute|hour|day|week|month|year)s?\s+ago\b/i);
  if (relative) {
    const amount = Number(relative[1]);
    const unit = relative[2].toLowerCase();
    const days = unit === 'year' ? amount * 365
      : unit === 'month' ? amount * 30
        : unit === 'week' ? amount * 7
          : unit === 'day' ? amount
            : unit === 'hour' ? amount / 24 : amount / 1440;
    const date = new Date(now.getTime() - days * 86400000);
    return date.toISOString().slice(0, 10);
  }
  if (/^yesterday$/i.test(label)) return new Date(now.getTime() - 86400000).toISOString().slice(0, 10);
  if (/^today$/i.test(label)) return now.toISOString().slice(0, 10);
  return label;
}

function readAttribute(openingTag, name) {
  const match = openingTag.match(new RegExp(`\\b${name}\\s*=\\s*["']([^"']+)["']`, 'i'));
  return match?.[1] || '';
}

function parseEntries(html) {
  const blocks = html.match(/<a\b(?=[^>]*\bclass=["'][^"']*\bcontent-block2\b[^"']*\bhub-block\b[^"']*["'])[^>]*>[\s\S]*?<\/a>/gi) || [];
  const entries = [];

  for (const block of blocks) {
    const openingTag = block.match(/^<a\b[^>]*>/i)?.[0] || '';
    const href = readAttribute(openingTag, 'href');
    if (!href.startsWith('/comm-link/')) continue;

    const titleMarkup = block.match(/<div\b[^>]*class=["'][^"']*\btitle\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1];
    const descriptionMarkup = block.match(/<div\b[^>]*class=["'][^"']*\bbody\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1];
    const postedMarkup = block.match(/<div\b[^>]*class=["'][^"']*\btime_ago\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1];
    const title = titleMarkup ? textContent(titleMarkup) : '';
    if (!title) continue;

    const description = descriptionMarkup ? textContent(descriptionMarkup) : '';
    const posted = postedMarkup ? textContent(postedMarkup).replace(/^Posted:\s*/i, '') : '';
    entries.push({
      title,
      description: description.length > 220 ? `${description.slice(0, 217).trimEnd()}…` : description,
      published: stablePublishDate(posted),
      url: new URL(`/en${href}`, 'https://robertsspaceindustries.com').href,
    });
    if (entries.length >= MAX_ENTRIES) break;
  }

  return entries;
}

const response = await fetch(SOURCE_URL, {
  headers: { 'User-Agent': '995911.xyz official Comm-Link snapshot updater' },
  signal: AbortSignal.timeout(20000),
});
if (!response.ok) throw new Error(`RSI Comm-Link returned HTTP ${response.status}`);

const entries = parseEntries(await response.text());
if (entries.length !== MAX_ENTRIES) {
  throw new Error(`Expected ${MAX_ENTRIES} official Comm-Link entries, found ${entries.length}. Existing snapshot was left unchanged.`);
}

await mkdir(dirname(OUTPUT_PATH), { recursive: true });
let previousSnapshot = null;
try {
  previousSnapshot = JSON.parse(await readFile(OUTPUT_PATH, 'utf8'));
} catch {
  // The first run creates the snapshot.
}

if (previousSnapshot && JSON.stringify(previousSnapshot.entries) === JSON.stringify(entries)) {
  console.log(`No new official Comm-Link entries. Snapshot remains unchanged at ${OUTPUT_PATH}`);
  process.exit(0);
}

const previousByUrl = new Map((previousSnapshot?.entries || []).map((entry) => [entry.url, entry]));
const entriesWithTranslations = entries.map((entry) => {
  const previous = previousByUrl.get(entry.url);
  if (!previous) return entry;
  const merged = { ...entry };
  for (const field of ['title', 'description']) {
    const translatedField = `${field}_zh`;
    const hashField = `${field}_source_sha256`;
    const glossaryHashField = `${field}_glossary_sha256`;
    if (previous[hashField] === sourceHash(entry[field]) && previous[translatedField]) {
      merged[translatedField] = previous[translatedField];
      merged[hashField] = previous[hashField];
      if (previous[glossaryHashField]) merged[glossaryHashField] = previous[glossaryHashField];
    }
  }
  return merged;
});

const rawEntries = (rows) => (rows || []).map(({ title, description, published, url }) => ({ title, description, published, url }));
if (previousSnapshot && JSON.stringify(rawEntries(previousSnapshot.entries)) === JSON.stringify(rawEntries(entries))) {
  console.log(`No new official Comm-Link source text. Snapshot remains unchanged at ${OUTPUT_PATH}`);
  process.exit(0);
}

const snapshot = {
  source: SOURCE_URL,
  fetchedAt: new Date().toISOString(),
  entries: entriesWithTranslations,
};
await writeFile(OUTPUT_PATH, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
console.log(`Saved ${entries.length} official Comm-Link entries to ${OUTPUT_PATH}`);
