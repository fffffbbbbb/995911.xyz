import { createHash } from 'node:crypto';
import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildBlueprintTranslations } from './生成蓝图预译.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const DATA_ROOT = join(ROOT, '脚本', '数据');
const AI_MODEL = '@cf/meta/m2m100-1.2b';
const AI_ENDPOINT = 'https://api.cloudflare.com/client/v4/accounts';
const DAILY_ESTIMATED_NEURON_BUDGET = 4_000;
const NEURONS_PER_MILLION_TOKENS = 31_050;
const MAX_CHUNK_CHARS = 900;
const MAX_SOURCE_CHARS_PER_RUN = 50_000;
const PLACEHOLDER = /^(?:\[[^\]\r\n]+\]|<\s*=.*?=\s*>|<(?:none|unknown)>|~mission\([^)]*\))$/i;
const API_PLACEHOLDER = /<[^>\r\n]+>|\[[^\]\r\n]+\]/g;
const MARKER = /QZPH\d{6}XQZ/g;
const delay = (milliseconds) => new Promise((resolveDelay) => setTimeout(resolveDelay, milliseconds));
const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));

export function sourceHash(value) {
  return createHash('sha256').update(String(value ?? ''), 'utf8').digest('hex');
}

export function isTranslatableSource(value) {
  return typeof value === 'string' && value.trim().length > 0 && !PLACEHOLDER.test(value.trim());
}

export function isUsableTranslation(source, translation) {
  return typeof translation === 'string' && translation.trim().length > 0
    && translation.trim() !== String(source ?? '').trim() && /[\u3400-\u9fff]/.test(translation);
}

export function glossaryFingerprint(source, glossaryMatcher) {
  const text = String(source ?? '');
  const signature = glossaryMatcher.findMatches(text)
    .map(({ start, end, replacement }) => `${text.slice(start, end).toLocaleUpperCase('en-US')}=${replacement}`)
    .join('\n');
  return sourceHash(signature);
}

export function translationFingerprint(source, glossaryMatcher) {
  return sourceHash(`${sourceHash(source)}:${glossaryFingerprint(source, glossaryMatcher)}`);
}

export function estimateNeurons(inputCharacters, outputCharacters) {
  const conservativeTokenEstimate = Math.max(0, Number(inputCharacters) || 0) + Math.max(0, Number(outputCharacters) || 0);
  return Math.ceil(conservativeTokenEstimate * NEURONS_PER_MILLION_TOKENS / 1_000_000);
}

function lower(value) {
  return String(value ?? '').trim().toLocaleLowerCase('en-US');
}

export function createGlossaryMatcher(terms) {
  const allowedShortTermCategories = /星系与地点|阵营与组织|制造商|任务与声望|阵营声望与等级|游戏术语与名称|游戏机制与操作|货币与经济|蓝图与制造|飞行与导航|商店与市场|物品类别/;
  const grouped = new Map();
  const exactGroups = new Map();
  for (const term of Array.isArray(terms) ? terms : []) {
    const chinese = String(term?.chinese ?? '').trim();
    if (!chinese) continue;
    for (const english of [term.english, ...(Array.isArray(term.aliases) ? term.aliases : [])]) {
      const text = String(english ?? '').trim();
      if (!text || text.length < 2 || /[\[\]<>\r\n]/.test(text)) continue;
      const key = text.toLocaleUpperCase('en-US');
      const group = grouped.get(key) || { translations: new Set(), categories: new Set() };
      group.translations.add(chinese);
      if (term.category) group.categories.add(String(term.category));
      grouped.set(key, group);
      const exactKey = lower(text);
      const exactValues = exactGroups.get(exactKey) || new Set();
      exactValues.add(chinese);
      exactGroups.set(exactKey, exactValues);
    }
  }

  const patterns = [];
  for (const [text, group] of grouped) {
    if (group.translations.size !== 1) continue;
    const translation = [...group.translations][0];
    const wordCount = (text.match(/[A-Z0-9]+/g) || []).length;
    if (wordCount < 2 && ![...group.categories].some((category) => allowedShortTermCategories.test(category)) && !/\d/.test(text)) continue;
    patterns.push({ text, replacement: translation });
  }
  patterns.sort((a, b) => b.text.length - a.text.length || a.text.localeCompare(b.text));

  const nodes = [{ next: new Map(), fail: 0, output: [] }];
  for (let id = 0; id < patterns.length; id += 1) {
    let state = 0;
    for (const character of patterns[id].text) {
      if (!nodes[state].next.has(character)) {
        nodes[state].next.set(character, nodes.length);
        nodes.push({ next: new Map(), fail: 0, output: [] });
      }
      state = nodes[state].next.get(character);
    }
    nodes[state].output.push(id);
  }

  const queue = [...nodes[0].next.values()];
  for (let cursor = 0; cursor < queue.length; cursor += 1) {
    const state = queue[cursor];
    for (const [character, child] of nodes[state].next) {
      let fallback = nodes[state].fail;
      while (fallback && !nodes[fallback].next.has(character)) fallback = nodes[fallback].fail;
      nodes[child].fail = nodes[fallback].next.get(character) ?? 0;
      nodes[child].output.push(...nodes[nodes[child].fail].output);
      queue.push(child);
    }
  }

  const exact = new Map([...exactGroups].filter(([, values]) => values.size === 1)
    .map(([key, values]) => [key, [...values][0]]));
  const findMatches = (text) => {
    const upper = text.toLocaleUpperCase('en-US');
    const found = [];
    let state = 0;
    for (let index = 0; index < upper.length; index += 1) {
      const character = upper[index];
      while (state && !nodes[state].next.has(character)) state = nodes[state].fail;
      state = nodes[state].next.get(character) ?? 0;
      for (const id of nodes[state].output) {
        const pattern = patterns[id];
        const start = index - pattern.text.length + 1;
        const end = index + 1;
        if (start < 0) continue;
        if (start > 0 && /[A-Za-z0-9]/.test(text[start - 1])) continue;
        if (end < text.length && /[A-Za-z0-9]/.test(text[end])) continue;
        found.push({ start, end, replacement: pattern.replacement });
      }
    }
    found.sort((a, b) => a.start - b.start || b.end - a.end);
    const selected = [];
    let cursor = 0;
    for (const match of found) {
      if (match.start < cursor) continue;
      selected.push(match);
      cursor = match.end;
    }
    return selected;
  };

  return { exact, findMatches, patternCount: patterns.length };
}

function protectText(source, glossaryMatcher) {
  const tokens = [];
  let serial = 0;
  const tokenFor = (value) => {
    const marker = `QZPH${String(++serial).padStart(6, '0')}XQZ`;
    tokens.push({ marker, value });
    return marker;
  };
  let text = String(source).replace(API_PLACEHOLDER, (value) => tokenFor(value));
  const matches = glossaryMatcher.findMatches(text);
  if (matches.length) {
    let cursor = 0;
    let output = '';
    for (const match of matches) {
      output += text.slice(cursor, match.start) + tokenFor(match.replacement);
      cursor = match.end;
    }
    text = output + text.slice(cursor);
  }
  return { text, tokens };
}

function chunksPreservingWhitespace(text, maximum = MAX_CHUNK_CHARS) {
  const chunks = [];
  let remaining = text;
  while (remaining.length > maximum) {
    const midpoint = Math.floor(maximum * 0.55);
    let cut = -1;
    for (const separator of ['\n\n', '\n', '. ', '! ', '? ', '; ', ', ', ' ']) {
      const index = remaining.lastIndexOf(separator, maximum);
      if (index >= midpoint && index + separator.length > cut) cut = index + separator.length;
    }
    if (cut <= 0) cut = maximum;
    chunks.push(remaining.slice(0, cut));
    remaining = remaining.slice(cut);
  }
  if (remaining) chunks.push(remaining);
  return chunks;
}

function hasEachMarkerExactlyOnce(text, markers) {
  return markers.every(({ marker }) => [...text.matchAll(new RegExp(marker, 'g'))].length === 1);
}

export async function translateWithGlossary(source, glossaryMatcher, translateChunk) {
  const original = String(source ?? '');
  const exact = glossaryMatcher.exact.get(lower(original));
  if (exact) return exact;
  const { text, tokens } = protectText(original, glossaryMatcher);
  if (!/[A-Za-z]/.test(text.replace(MARKER, ''))) {
    let restored = text;
    for (const { marker, value } of tokens) restored = restored.replace(marker, value);
    return restored;
  }

  const translatedChunks = [];
  for (const chunk of chunksPreservingWhitespace(text)) {
    const chunkMarkers = tokens.filter(({ marker }) => chunk.includes(marker));
    let translated = await translateChunk(chunk);
    if (!hasEachMarkerExactlyOnce(translated, chunkMarkers)) {
      const parts = chunk.split(/(QZPH\d{6}XQZ)/g);
      const rebuilt = [];
      for (const part of parts) {
        if (/^QZPH\d{6}XQZ$/.test(part) || !/[A-Za-z]/.test(part)) rebuilt.push(part);
        else rebuilt.push(await translateChunk(part));
      }
      translated = rebuilt.join('');
    }
    if (!hasEachMarkerExactlyOnce(translated, chunkMarkers)) throw new Error('术语保护标记无法完整还原');
    translatedChunks.push(translated);
  }

  let result = translatedChunks.join('');
  for (const { marker, value } of tokens) {
    const occurrences = [...result.matchAll(new RegExp(marker, 'g'))].length;
    if (occurrences !== 1) throw new Error(`保护标记 ${marker} 出现 ${occurrences} 次`);
    result = result.replace(marker, value);
  }
  if (MARKER.test(result)) throw new Error('译文包含未还原的术语标记');
  return result.trim();
}

function addKnownTranslation(known, source, translation) {
  if (!isTranslatableSource(source) || !isUsableTranslation(source, translation)) return;
  const key = sourceHash(source);
  const previous = known.get(key);
  if (!previous || previous.source === source) known.set(key, { source, translation: translation.trim() });
}

function getKnownTranslation(known, source) {
  const entry = known.get(sourceHash(source));
  return entry?.source === source ? entry.translation : '';
}

function addTranslationTarget(candidates, known, matcher, source, apply) {
  if (!isTranslatableSource(source)) return;
  const exact = matcher.exact.get(lower(source));
  if (exact && isUsableTranslation(source, exact)) {
    apply(exact);
    addKnownTranslation(known, source, exact);
    return;
  }
  const existing = getKnownTranslation(known, source);
  if (existing) {
    apply(existing);
    return;
  }
  let candidate = candidates.get(source);
  if (!candidate) {
    candidate = { source, targets: [] };
    candidates.set(source, candidate);
  }
  candidate.targets.push(apply);
}

async function loadCurrentMissions(missionRoot, manifest) {
  const missions = [];
  for (let page = 1; page <= manifest.pageCount; page += 1) {
    const payload = await readJson(join(missionRoot, 'snapshots', manifest.snapshotId, `page-${page}.json`));
    if (!Array.isArray(payload.data)) throw new Error(`任务快照第 ${page} 页格式无效`);
    missions.push(...payload.data);
  }
  return missions;
}

async function callWorkersAi(text, context) {
  const reserve = estimateNeurons(text.length, text.length * 2);
  if (context.estimatedNeurons + reserve > DAILY_ESTIMATED_NEURON_BUDGET) {
    const error = new Error('达到项目每日 Workers AI 预估额度，剩余文本留待下次运行');
    error.code = 'PROJECT_DAILY_BUDGET';
    throw error;
  }
  if (context.sourceCharacters + text.length > MAX_SOURCE_CHARS_PER_RUN) {
    const error = new Error('达到本轮文本长度上限，剩余文本留待下次运行');
    error.code = 'RUN_TEXT_LIMIT';
    throw error;
  }

  const url = `${AI_ENDPOINT}/${encodeURIComponent(context.accountId)}/ai/run/${AI_MODEL}`;
  let lastError;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await context.fetchImpl(url, {
        method: 'POST',
        headers: { authorization: `Bearer ${context.apiToken}`, 'content-type': 'application/json' },
        body: JSON.stringify({ text, source_lang: 'english', target_lang: 'chinese' }),
        signal: AbortSignal.timeout(45_000),
      });
      const payload = await response.json().catch(() => ({}));
      const translated = String(payload?.result?.translated_text ?? '').trim();
      if (response.status === 429 || response.status === 402
          || /quota|neuron|daily limit|rate limit|capacity/i.test(JSON.stringify(payload?.errors || payload?.message || ''))) {
        const error = new Error(`Workers AI 暂不可用（HTTP ${response.status}），译文保留待处理`);
        error.code = 'UPSTREAM_LIMIT';
        throw error;
      }
      if (!response.ok || payload.success === false) throw new Error(`Workers AI HTTP ${response.status}: ${JSON.stringify(payload.errors || payload)}`);
      const actual = estimateNeurons(text.length, translated.length);
      context.estimatedNeurons += Math.max(1, actual);
      context.sourceCharacters += text.length;
      context.calls += 1;
      if (!isUsableTranslation(text, translated)) throw new Error('Workers AI 返回空译文或未包含中文');
      await delay(250);
      return translated;
    } catch (error) {
      if (error?.code === 'UPSTREAM_LIMIT' || error?.code === 'PROJECT_DAILY_BUDGET' || error?.code === 'RUN_TEXT_LIMIT') throw error;
      lastError = error;
      if (attempt < 2) await delay(700 * (attempt + 1));
    }
  }
  throw lastError || new Error('Workers AI 请求失败');
}

async function atomicWrite(path, contents) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  await writeFile(temporary, contents, 'utf8');
  await rename(temporary, path);
}

export async function syncIncrementalPretranslations({
  root = ROOT,
  fetchImpl = fetch,
  accountId = process.env.CLOUDFLARE_ACCOUNT_ID || '',
  apiToken = process.env.CLOUDFLARE_API_TOKEN || '',
  dryRun = false,
  log = console.log,
} = {}) {
  const dataRoot = join(root, '脚本', '数据');
  const missionRoot = join(dataRoot, '静态快照', 'v1', '任务');
  const missionBundlePath = join(dataRoot, '任务预翻译.json');
  const newsPath = join(dataRoot, 'CommLink最新新闻.json');
  const glossaryPath = join(dataRoot, '游戏术语表.json');
  const [manifest, originalBundle, glossary, news, catalog] = await Promise.all([
    readJson(join(missionRoot, 'latest.json')),
    readJson(missionBundlePath),
    readJson(glossaryPath),
    readJson(newsPath),
    readJson(join(dataRoot, '静态快照', 'v1', '蓝图', 'catalog.json')),
  ]);
  const missions = await loadCurrentMissions(missionRoot, manifest);

  const bundle = structuredClone(originalBundle);
  bundle.schemaVersion = 1;
  bundle.tasks ||= {};
  bundle.blueprints ||= {};
  const matcher = createGlossaryMatcher(glossary.terms);
  const known = new Map();
  const candidates = new Map();
  const taskFields = [];
  const canMigrateLegacyPack = originalBundle.sourceSha === manifest.sourceSha;

  for (const mission of missions) {
    const uuid = String(mission.uuid || '').toLowerCase();
    if (!uuid) continue;
    const current = bundle.tasks[uuid] || {};
    const next = { ...current };
    for (const [field, fingerprintField, source] of [
      ['title', 'titleFingerprintSha256', String(mission.title || '')],
      ['description', 'descriptionFingerprintSha256', String(mission.description || '')],
    ]) {
      const fingerprint = translationFingerprint(source, matcher);
      const storedTranslation = current[field];
      const storedFingerprint = current[fingerprintField];
      const storedSourceHash = current[`${field}SourceSha256`];
      const storedGlossaryHash = current[`${field}GlossarySha256`];
      const isLegacySameSnapshot = !storedFingerprint && !storedSourceHash && !storedGlossaryHash && canMigrateLegacyPack
        && isUsableTranslation(source, storedTranslation);
      const isLegacySplitFingerprint = storedSourceHash === sourceHash(source)
        && storedGlossaryHash === glossaryFingerprint(source, matcher);
      if (isUsableTranslation(source, storedTranslation)
          && (storedFingerprint === fingerprint || isLegacySplitFingerprint || isLegacySameSnapshot)) {
        next[fingerprintField] = fingerprint;
        addKnownTranslation(known, source, storedTranslation);
      } else {
        delete next[field];
        delete next[fingerprintField];
      }
      delete next[`${field}SourceSha256`];
      delete next[`${field}GlossarySha256`];
      taskFields.push({ uuid, field, fingerprintField, source, next });
    }
    bundle.tasks[uuid] = next;
  }

  const newsEntries = Array.isArray(news.entries) ? news.entries : [];
  for (const entry of newsEntries) {
    for (const [field, hashField, glossaryHashField] of [
      ['title', 'title_source_sha256', 'title_glossary_sha256'],
      ['description', 'description_source_sha256', 'description_glossary_sha256'],
    ]) {
      const source = String(entry[field] || '');
      const translatedField = `${field}_zh`;
      const hash = sourceHash(source);
      const termHash = glossaryFingerprint(source, matcher);
      if (isUsableTranslation(source, entry[translatedField]) && entry[hashField] === hash
          && entry[glossaryHashField] === termHash) {
        addKnownTranslation(known, source, entry[translatedField]);
      } else {
        delete entry[translatedField];
        delete entry[hashField];
        delete entry[glossaryHashField];
      }
    }
  }

  const blueprintBuild = buildBlueprintTranslations(catalog, glossary, bundle);
  Object.assign(bundle, blueprintBuild);
  const blueprintFields = [];
  for (const item of catalog.items || []) {
    const name = String(item.name || '').trim();
    const uuid = String(item.uuid || '').toLowerCase();
    if (!name || !uuid) continue;
    bundle.blueprints[uuid] ||= { terms: {}, missions: {} };
    const terms = bundle.blueprints[uuid]?.terms || {};
    const translation = terms[name];
    if (isUsableTranslation(name, translation)) addKnownTranslation(known, name, translation);
    blueprintFields.push({ uuid, name, terms });
  }

  for (const field of taskFields) {
    const entry = bundle.tasks[field.uuid];
    if (entry[field.field]) continue;
    addTranslationTarget(candidates, known, matcher, field.source, (translation) => {
      entry[field.field] = translation;
      entry[field.fingerprintField] = translationFingerprint(field.source, matcher);
    });
  }

  for (const entry of newsEntries) {
    for (const [field, hashField, glossaryHashField] of [
      ['title', 'title_source_sha256', 'title_glossary_sha256'],
      ['description', 'description_source_sha256', 'description_glossary_sha256'],
    ]) {
      if (entry[`${field}_zh`]) continue;
      const source = String(entry[field] || '');
      const targetHash = field === 'title' ? 'title_source_sha256' : 'description_source_sha256';
      addTranslationTarget(candidates, known, matcher, source, (translation) => {
        entry[`${field}_zh`] = translation;
        entry[targetHash] = sourceHash(source);
        entry[glossaryHashField] = glossaryFingerprint(source, matcher);
      });
    }
  }

  for (const { uuid, name, terms } of blueprintFields) {
    if (isUsableTranslation(name, terms[name])) continue;
    addTranslationTarget(candidates, known, matcher, name, (translation) => {
      terms[name] = translation;
      bundle.blueprints[uuid].terms = terms;
    });
  }

  let pending = [...candidates.values()];
  for (const candidate of pending) {
    const translation = getKnownTranslation(known, candidate.source);
    if (!translation) continue;
    for (const apply of candidate.targets) apply(translation);
    candidates.delete(candidate.source);
  }
  pending = [...candidates.values()];

  const utcDate = new Date().toISOString().slice(0, 10);
  const previousUsage = originalBundle.translationUsage || {};
  const context = {
    accountId,
    apiToken,
    fetchImpl,
    estimatedNeurons: previousUsage.utcDate === utcDate ? Number(previousUsage.estimatedNeurons) || 0 : 0,
    sourceCharacters: 0,
    calls: 0,
  };
  let stopReason = '';
  if (!dryRun && pending.length && (!accountId || !apiToken)) {
    stopReason = '未配置 CLOUDFLARE_ACCOUNT_ID / CLOUDFLARE_API_TOKEN，AI 未调用';
    log(`::warning::${stopReason}`);
  } else if (!dryRun) {
    for (const candidate of pending) {
      try {
        const translated = await translateWithGlossary(candidate.source, matcher,
          (chunk) => callWorkersAi(chunk, context));
        if (!isUsableTranslation(candidate.source, translated)) continue;
        addKnownTranslation(known, candidate.source, translated);
        for (const apply of candidate.targets) apply(translated);
        candidates.delete(candidate.source);
      } catch (error) {
        stopReason = String(error?.message || error);
        log(`::warning::增量预译暂停，剩余文本保留待下次运行。${stopReason}`);
        break;
      }
    }
  }

  const finalBlueprintBuild = buildBlueprintTranslations(catalog, glossary, bundle);
  Object.assign(bundle, finalBlueprintBuild);
  bundle.sourceSnapshot = manifest.snapshotId;
  bundle.sourceSha = manifest.sourceSha;
  bundle.stats = {
    records: missions.length,
    taskEntries: Object.keys(bundle.tasks).length,
    translatedTitles: missions.filter((mission) => isUsableTranslation(mission.title, bundle.tasks[String(mission.uuid || '').toLowerCase()]?.title)).length,
    translatedDescriptions: missions.filter((mission) => isUsableTranslation(mission.description, bundle.tasks[String(mission.uuid || '').toLowerCase()]?.description)).length,
  };
  if (context.calls || previousUsage.utcDate === utcDate) {
    bundle.translationUsage = {
      utcDate,
      estimatedNeurons: context.estimatedNeurons,
      dailyEstimatedNeuronBudget: DAILY_ESTIMATED_NEURON_BUDGET,
      model: AI_MODEL,
    };
  }

  const bundleContentChanged = JSON.stringify(bundle) !== JSON.stringify(originalBundle);
  if (bundleContentChanged) bundle.generatedAt = new Date().toISOString();
  const missionJson = `${JSON.stringify(bundle)}\n`;
  const newsJson = `${JSON.stringify(news, null, 2)}\n`;
  const originalMissionJson = await readFile(missionBundlePath, 'utf8');
  const originalNewsJson = await readFile(newsPath, 'utf8');
  const missionChanged = originalMissionJson.trim() !== missionJson.trim();
  const newsChanged = originalNewsJson.trim() !== newsJson.trim();
  const unresolved = candidates.size;
  const result = {
    snapshot: manifest.snapshotId,
    tasks: missions.length,
    blueprints: catalog.items?.length || 0,
    news: newsEntries.length,
    model: AI_MODEL,
    glossaryPatterns: matcher.patternCount,
    AIEnabled: Boolean(accountId && apiToken && !dryRun),
    modelCalls: context.calls,
    estimatedNeuronsToday: context.estimatedNeurons,
    pendingBeforeAI: pending.length,
    unresolvedAfterRun: unresolved,
    missionBundleChanged: missionChanged,
    newsChanged,
    stopReason,
    dryRun,
  };
  log(JSON.stringify(result, null, 2));

  if (!dryRun) {
    if (missionChanged) await atomicWrite(missionBundlePath, missionJson);
    if (newsChanged) await atomicWrite(newsPath, newsJson);
  }
  return result;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  await syncIncrementalPretranslations({ dryRun: process.argv.includes('--dry-run') });
}
