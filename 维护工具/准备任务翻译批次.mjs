import { readFile, writeFile, rename } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const snapshotRoot = join(root, '脚本', '数据', '静态快照', 'v1', '任务');
const outputPath = join(root, '_本地化源', '任务预翻译批次.json');
const placeholder = /^(?:\[[^\]\r\n]+\]|<\s*=.*?=\s*>|<(?:none|unknown)>)$/i;
const readJson = async (path) => JSON.parse(await readFile(path, 'utf8'));
const isSourceText = (value) => typeof value === 'string' && value.trim() && !placeholder.test(value.trim());
const validTranslation = (source, translation) => typeof translation === 'string'
  && translation.trim() && translation.trim() !== source && /[\u3400-\u9fff]/.test(translation);

function addCandidate(index, source, translation) {
  if (!isSourceText(source) || !validTranslation(source, translation)) return;
  const values = index.get(source) || new Set();
  values.add(translation.trim());
  index.set(source, values);
}

function toRows(groups, records, field, oldRows = []) {
  const oldBySource = new Map();
  for (const row of oldRows) addCandidate(oldBySource, row.original, row.translation);
  for (const record of records) addCandidate(oldBySource, record[field], record[`${field}_zh`]);

  return [...groups].map(([source, uuids]) => {
    const existing = oldBySource.get(source);
    const translation = existing?.size === 1 ? [...existing][0] : null;
    const keepInternalTitle = field === 'title' && oldRows.some((row) => row.original === source
      && row.source === '任务源仅提供内部标识，保留原文')
      && !records.some((record) => uuids.includes(record.uuid) && isSourceText(record.description));
    return {
      original: source,
      translation,
      source: translation ? '既有项目预译' : keepInternalTitle ? '任务源仅提供内部标识，保留原文' : null,
      occurrences: uuids.length,
      uuids,
      ambiguous: Boolean(existing && existing.size > 1),
    };
  });
}

export async function prepareMissionTranslationBatch() {
  const manifest = await readJson(join(snapshotRoot, 'latest.json'));
  if (!manifest.snapshotId || !Number.isInteger(manifest.pageCount)) throw new Error('任务快照清单无效。');
  const bundle = await readJson(join(root, '脚本', '数据', '任务预翻译.json'));
  const previous = await readJson(join(root, '_本地化源', '任务预翻译首轮.json'));
  let previousBatch = null;
  try { previousBatch = await readJson(outputPath); } catch {}
  const bundleTasks = new Map(Object.entries(bundle.tasks || {}).map(([uuid, task]) => [uuid.toLowerCase(), task]));
  const previousRecords = new Map((previous.records || []).map((row) => [String(row.uuid || '').toLowerCase(), row]));
  const records = [];

  for (let page = 1; page <= manifest.pageCount; page += 1) {
    const data = await readJson(join(snapshotRoot, 'snapshots', manifest.snapshotId, `page-${page}.json`));
    if (!Array.isArray(data.data)) throw new Error(`任务快照第 ${page} 页格式无效。`);
    for (const mission of data.data) {
      const uuid = String(mission.uuid || '').toLowerCase();
      if (!uuid) continue;
      const old = previousRecords.get(uuid) || {};
      const saved = bundleTasks.get(uuid) || {};
      records.push({
        uuid,
        debug_name: mission.debug_name || '',
        title: mission.title || '',
        title_zh: validTranslation(mission.title, saved.title) ? saved.title : (old.title_zh || null),
        description: mission.description || '',
        description_sha256: '',
        description_zh: validTranslation(mission.description, saved.description) ? saved.description : (old.description_zh || null),
      });
    }
  }

  const titleGroups = new Map();
  const descriptionGroups = new Map();
  for (const record of records) {
    if (isSourceText(record.title)) {
      const uuids = titleGroups.get(record.title) || [];
      uuids.push(record.uuid);
      titleGroups.set(record.title, uuids);
    }
    if (isSourceText(record.description)) {
      const uuids = descriptionGroups.get(record.description) || [];
      uuids.push(record.uuid);
      descriptionGroups.set(record.description, uuids);
    }
  }

  const titles = toRows(titleGroups, records, 'title', [...(previous.titles || []), ...(previousBatch?.titles || [])]);
  const descriptions = toRows(descriptionGroups, records, 'description', [...(previous.descriptions || []), ...(previousBatch?.descriptions || [])]);
  const titleBySource = new Map(titles.map((row) => [row.original, row.translation]));
  const descriptionBySource = new Map(descriptions.map((row) => [row.original, row.translation]));
  for (const record of records) {
    record.title_zh = titleBySource.get(record.title) || null;
    record.description_zh = descriptionBySource.get(record.description) || null;
    record.title_source = record.title_zh ? '已有预译' : null;
    record.description_source = record.description_zh ? '已有预译' : null;
  }

  const data = {
    schemaVersion: 2,
    sourceSnapshot: manifest.snapshotId,
    sourceSha: manifest.sourceSha,
    generatedAt: new Date().toISOString(),
    stats: {
      tasks: records.length,
      uniqueTitles: titles.length,
      titleTranslated: titles.filter((row) => row.translation).length,
      titleInstancesTranslated: records.filter((row) => row.title_zh).length,
      uniqueDescriptions: descriptions.length,
      descriptionsTranslated: descriptions.filter((row) => row.translation).length,
      descriptionInstancesTranslated: records.filter((row) => row.description_zh).length,
      titleAmbiguous: titles.filter((row) => row.ambiguous).length,
      descriptionAmbiguous: descriptions.filter((row) => row.ambiguous).length,
      missingSourceDescriptions: records.filter((row) => !isSourceText(row.description)).length,
    },
    titles,
    descriptions,
    records,
  };

  const temporary = `${outputPath}.tmp`;
  await writeFile(temporary, JSON.stringify(data), 'utf8');
  await rename(temporary, outputPath);
  const pendingTitles = titles.filter((row) => !row.translation && row.source !== '任务源仅提供内部标识，保留原文').length;
  const pendingDescriptions = descriptions.filter((row) => !row.translation).length;
  console.log(JSON.stringify({ outputPath, snapshot: manifest.snapshotId, tasks: records.length,
    titles: titles.length, pendingTitles, descriptions: descriptions.length, pendingDescriptions,
    missingSourceDescriptions: data.stats.missingSourceDescriptions }, null, 2));
  return data;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) await prepareMissionTranslationBatch();
