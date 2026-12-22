import { readFile, writeFile, rename } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { BLUEPRINT_TYPES, BLUEPRINT_TERMS, BLUEPRINT_NAME_OVERRIDES } from '../脚本/数据/蓝图术语.js';

const root = fileURLToPath(new URL('../', import.meta.url));
const lower = (text) => String(text || '').trim().toLocaleLowerCase('en-US');
const compact = (text) => lower(text).replace(/^item_name_?/, '').replace(/[^a-z0-9]/g, '').replace(/scitem$/, '');
const uniqueTranslation = (rows) => {
  const values = [...new Set(rows.map((row) => row.chinese).filter(Boolean))];
  return values.length === 1 ? values[0] : '';
};

export function buildBlueprintTranslations(catalog, glossary, original) {
  const bundle = structuredClone(original);
  bundle.blueprints ||= {};
  const index = new Map();
  for (const term of glossary.terms || []) {
    if (!term.chinese) continue;
    for (const name of [term.english, ...(term.aliases || [])]) {
      if (!name) continue;
      const key = lower(name);
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(term);
    }
  }
  const labels = { ...(bundle.blueprintTerms || {}), ...Object.fromEntries(BLUEPRINT_TYPES), ...Object.fromEntries(BLUEPRINT_TERMS) };
  // 制造部位中的 Barrel 由任务共用术语表提供。
  delete labels.Barrel;
  delete labels.Barrels;
  const labelSet = new Set(catalog.items.flatMap((item) => [item.typeLabel, ...(item.materials || [])]).filter(Boolean));
  for (const label of labelSet) {
    const translation = labels[label] || uniqueTranslation(index.get(lower(label)) || []);
    if (translation) labels[label] = translation;
  }
  const unresolved = [];
  let translated = 0;
  for (const item of catalog.items) {
    if (!item.name) continue;
    const existing = bundle.blueprints[item.uuid] || { terms: {}, missions: {} };
    existing.terms ||= {};
    const candidates = index.get(lower(item.name)) || [];
    let translation = BLUEPRINT_NAME_OVERRIDES.get(item.uuid) || uniqueTranslation(candidates) || existing.terms[item.name];
    if (!translation && candidates.length) {
      const className = compact(item.className);
      const matchingKeys = candidates.filter((row) => className && (row.sourceKeys || []).some((key) => compact(key) === className));
      translation = uniqueTranslation(matchingKeys);
      if (!translation) {
        const type = lower(item.typeLabel);
        const matchingType = candidates.filter((row) => lower(row.subCategory) === type);
        translation = uniqueTranslation(matchingType);
      }
    }
    if (translation) {
      existing.terms[item.name] = translation;
      bundle.blueprints[item.uuid] = existing;
      translated++;
    } else {
      unresolved.push({ uuid: item.uuid, name: item.name });
    }
  }
  bundle.blueprintTerms = labels;
  bundle.blueprintStats = { catalogCount: catalog.items.length, translatedNames: translated, unresolvedNames: unresolved };
  return bundle;
}

export async function updateBlueprintTranslations() {
  const file = (name) => resolve(root, '脚本/数据', name);
  const readJson = async (name) => JSON.parse(await readFile(file(name), 'utf8'));
  const [catalog, glossary, original] = await Promise.all([
    readJson('静态快照/v1/蓝图/catalog.json'), readJson('游戏术语表.json'), readJson('任务预翻译.json'),
  ]);
  const bundle = buildBlueprintTranslations(catalog, glossary, original);
  const destination = file('任务预翻译.json');
  await writeFile(destination + '.tmp', JSON.stringify(bundle), 'utf8');
  await rename(destination + '.tmp', destination);
  console.log(`蓝图名称已预译 ${bundle.blueprintStats.translatedNames} 条，待核对 ${bundle.blueprintStats.unresolvedNames.length} 条。`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) await updateBlueprintTranslations();
