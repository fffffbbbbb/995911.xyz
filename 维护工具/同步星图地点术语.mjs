import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GLOSSARY_PATH = path.join(ROOT, '脚本', '数据', '游戏术语表.json');
const CHINESE_INI_PATH = path.join(ROOT, '_本地化源', 'global.ini');
const ENGLISH_INI_URL = 'https://raw.githubusercontent.com/Dymerz/StarCitizen-Localization/main/data/Localization/english/global.ini';
const WRITE = process.argv.includes('--write');

const hasChinese = (text) => /[\u3400-\u9fff]/.test(String(text || ''));
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

function parseIni(text) {
  const values = new Map();
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(';') || trimmed.startsWith('#')) continue;
    const equals = line.indexOf('=');
    if (equals <= 0) continue;
    const key = line.slice(0, equals).trim().split(',')[0].trim().toLocaleLowerCase('en-US');
    if (!key) continue;
    values.set(key, { key: line.slice(0, equals).trim().split(',')[0].trim(), value: line.slice(equals + 1).trim() });
  }
  return values;
}

function isLocationSourceKey(key) {
  return /(?:area_map_|stanton|pyro|nyx|newbabbage|grimhex|aaronhalo|orison|jumppoint|location|ui_pregame|atc_|asteroidcluster_|miningasteroidbase|miningclaim_|executivehangar_|contestedzone|ghostarena|kaboos_starmap_name|delamar|rockcracker|nyx_|rr_[a-z0-9]+_l\d|socialstation)/i.test(key);
}

function sourcePriority(key) {
  if (/^(?:mission_location_|(?:stanton|pyro|nyx)\d|area_map_|ui_pregame_port_|rr_[a-z0-9]+_l|nyx_|delamar_)/i.test(key)) return 3;
  if (/(?:jump|location|asteroidcluster|miningasteroidbase|rockcracker)/i.test(key)) return 2;
  return 1;
}

function normalizeName(value) {
  return String(value || '').normalize('NFKC').toLocaleLowerCase('en-US').replace(/[^a-z0-9]/g, '');
}

async function main() {
  const glossary = JSON.parse(await readFile(GLOSSARY_PATH, 'utf8'));
  const chineseText = await readFile(CHINESE_INI_PATH, 'utf8');
  const response = await fetch(ENGLISH_INI_URL, { signal: AbortSignal.timeout(60_000), headers: { 'user-agent': '995911-Starmap-Glossary-Sync/1.0' } });
  if (!response.ok) throw new Error(`英文 INI 获取失败（HTTP ${response.status}）`);
  const englishBytes = Buffer.from(await response.arrayBuffer());
  const englishText = new TextDecoder('utf-8', { fatal: true }).decode(englishBytes);
  const chinese = parseIni(chineseText);
  const english = parseIni(englishText);
  const apiNames = new Map();
  const dataDir = path.join(ROOT, '星图数据', '系统');
  for (const entry of await (await import('node:fs/promises')).readdir(dataDir)) {
    if (!entry.endsWith('.json')) continue;
    const shard = JSON.parse(await readFile(path.join(dataDir, entry), 'utf8'));
    for (const item of [...(shard.locations || []), ...(shard.celestialObjects || [])]) {
      if (item.name) apiNames.set(normalizeName(item.name), item.name.trim());
    }
  }

  const pairsByName = new Map();
  for (const [normalizedKey, englishEntry] of english) {
    const nameKey = normalizeName(englishEntry.value);
    const apiName = apiNames.get(nameKey);
    if (!apiName) continue;
    const chineseEntry = chinese.get(normalizedKey);
    if (!chineseEntry || !hasChinese(chineseEntry.value) || !isLocationSourceKey(chineseEntry.key)) continue;
    const group = pairsByName.get(nameKey) || { english: apiName, pairs: [] };
    group.pairs.push({ key: chineseEntry.key, english: englishEntry.value.trim(), chinese: chineseEntry.value.trim(), priority: sourcePriority(chineseEntry.key) });
    pairsByName.set(nameKey, group);
  }

  const terms = glossary.terms || (glossary.terms = []);
  const byEnglish = new Map();
  for (const term of terms) {
    if (typeof term.english !== 'string') continue;
    const key = term.english.trim().toLocaleLowerCase('en-US');
    const group = byEnglish.get(key) || [];
    group.push(term);
    byEnglish.set(key, group);
  }

  let added = 0;
  let enriched = 0;
  let ambiguous = 0;
  const unresolved = [];
  const exact = [];
  for (const [nameKey, group] of pairsByName) {
    const glossaryKey = group.english.toLocaleLowerCase('en-US');
    const candidateTerms = byEnglish.get(glossaryKey) || [];
    const existingLocations = candidateTerms.filter((term) => term.category === '星系与地点' && hasChinese(term.chinese));
    const translationCounts = new Map();
    for (const pair of group.pairs) translationCounts.set(pair.chinese, (translationCounts.get(pair.chinese) || 0) + pair.priority);
    const sorted = [...translationCounts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'));
    let selectedChinese = null;
    if (sorted.length && sorted.length > 1 && sorted[0][1] === sorted[1][1]) {
      const existingChoices = [...new Set(existingLocations.map((term) => term.chinese))];
      selectedChinese = existingChoices.length === 1 && sorted.some(([chinese, score]) => chinese === existingChoices[0] && score === sorted[0][1])
        ? existingChoices[0]
        : null;
      if (!selectedChinese) {
        ambiguous += 1;
        unresolved.push(group.english);
        continue;
      }
    } else if (sorted.length) {
      selectedChinese = sorted[0][0];
    } else {
      const existingChoices = [...new Set(existingLocations.map((term) => term.chinese))];
      selectedChinese = existingChoices.length === 1 ? existingChoices[0] : null;
    }
    if (!selectedChinese) continue;
    const keys = [...new Set(group.pairs.filter((pair) => pair.chinese === selectedChinese).map((pair) => pair.key))];
    const sourceValues = [...new Set(group.pairs.filter((pair) => pair.chinese === selectedChinese).map((pair) => pair.chinese))];
    if (existingLocations.length) {
      const existingLocation = existingLocations.find((term) => term.chinese === selectedChinese) || existingLocations[0];
      existingLocation.chinese = selectedChinese;
      existingLocation.sourceKeys = [...new Set([...(existingLocation.sourceKeys || []), ...keys])];
      existingLocation.sourceValues = [...new Set([...(existingLocation.sourceValues || []), ...sourceValues])];
      existingLocation.aliases = [...new Set([...(existingLocation.aliases || []), ...group.pairs.map((pair) => pair.english).filter((name) => name !== group.english)])];
      const auditNote = '星图地点名称已由中英 global.ini 同资源键配对核对。';
      if (!String(existingLocation.notes || '').includes(auditNote)) {
        existingLocation.notes = [existingLocation.notes, auditNote].filter(Boolean).join(' ');
      }
      for (const duplicate of existingLocations) {
        if (duplicate === existingLocation) continue;
        existingLocation.sourceKeys = [...new Set([...(existingLocation.sourceKeys || []), ...(duplicate.sourceKeys || [])])];
        existingLocation.sourceValues = [...new Set([...(existingLocation.sourceValues || []), ...(duplicate.sourceValues || [])])];
        existingLocation.aliases = [...new Set([...(existingLocation.aliases || []), ...(duplicate.aliases || [])])];
        const duplicateIndex = terms.indexOf(duplicate);
        if (duplicateIndex >= 0) terms.splice(duplicateIndex, 1);
      }
      enriched += 1;
    } else {
      const term = {
        english: group.english,
        chinese: selectedChinese,
        aliases: [...new Set(group.pairs.map((pair) => pair.english).filter((name) => name !== group.english))],
        category: '星系与地点',
        sourceKeys: keys,
        sourceValues,
        reviewStatus: '中英 INI 同键配对（星图名称）',
        notes: '英文与简体中文取自同一 global.ini 资源键，供星图、任务、蓝图共用。',
      };
      terms.push(term);
      const list = byEnglish.get(glossaryKey) || [];
      list.push(term);
      byEnglish.set(glossaryKey, list);
      added += 1;
    }
    exact.push(group.english);
  }

  glossary.source = glossary.source || {};
  glossary.source.termCount = terms.length;
  glossary.source.indexedSourceKeys = new Set(terms.flatMap((term) => term.sourceKeys || [])).size;
  const output = `${JSON.stringify(glossary, null, 2)}\n`;
  console.log(JSON.stringify({
    pairedIniKeys: [...chinese.keys()].filter((key) => english.has(key)).length,
    matchedApiNames: exact.length,
    added,
    enriched,
    ambiguous,
    ambiguousNames: unresolved,
    glossaryTerms: terms.length,
    glossarySha256: sha256(output),
    write: WRITE,
  }, null, 2));
  if (WRITE) await writeFile(GLOSSARY_PATH, output, 'utf8');
}

main().catch((error) => {
  console.error(error?.stack || error);
  process.exitCode = 1;
});
