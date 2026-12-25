import { existsSync } from 'node:fs';
import { readFile, writeFile, rename } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const sourceUrl = 'https://raw.githubusercontent.com/StarCitizenWiki/scunpacked-data/master/ships.json';
const sourcePath = process.env.SCUNPACKED_SHIPS_JSON || join(process.env.TEMP || process.env.TMP || root, 'scunpacked-ships.json');
const outputPath = join(root, '脚本', '数据', '舰船查询.json');
const taskPath = join(root, '_本地化源', '舰船翻译任务.json');
const translationPath = join(root, '脚本', '数据', '舰船本地翻译.json');
const glossaryPath = join(root, '脚本', '数据', '游戏术语表.json');
const cargoPath = join(root, '脚本', '数据', '货舱目录.json');
const isPlaceholder = (value) => !value || /^\s*(?:<=\s*PLACEHOLDER\s*=>|<\s*=.*?=\s*>|Unknown Manufacturer|N\/A|None)\s*$/i.test(String(value));
const uniqueTexts = new Set();

function displayShipName(ship) {
  const name = String(ship.Name || ship.ClassName || '').trim();
  const manufacturer = ship.Manufacturer || {};
  const aliases = [manufacturer.Name, manufacturer.Code, String(manufacturer.Name || '').split(/\s+/)[0]]
    .map((value) => String(value || '').trim())
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);
  for (const alias of aliases) {
    const prefix = new RegExp(`^${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[-–—:]?\\s*`, 'i');
    if (prefix.test(name)) return name.replace(prefix, '').trim() || name;
  }
  return name;
}

if (!existsSync(sourcePath)) {
  const response = await fetch(sourceUrl);
  if (!response.ok) throw new Error(`下载 SCUnpacked ships.json 失败：HTTP ${response.status}`);
  await writeFile(sourcePath, Buffer.from(await response.arrayBuffer()));
}

const sourceBytes = await readFile(sourcePath);
const sourceRows = JSON.parse(sourceBytes.toString('utf8'));
const ships = sourceRows.filter((ship) => ship.IsSpaceship === true);
const glossary = JSON.parse(await readFile(glossaryPath, 'utf8'));
const cargo = JSON.parse(await readFile(cargoPath, 'utf8'));
const savedTranslations = existsSync(translationPath)
  ? JSON.parse(await readFile(translationPath, 'utf8'))
  : { schemaVersion: 1, translations: {} };
const translated = savedTranslations.translations || {};

function buildTermIndex(terms) {
  const groups = new Map();
  const categoryGroups = new Map();
  for (const term of terms || []) {
    const english = String(term.english || '').trim();
    const chinese = String(term.chinese || '').trim();
    if (!english || !chinese || english.toLocaleLowerCase('en-US') === chinese.toLocaleLowerCase('en-US')) continue;
    const key = english.toLocaleLowerCase('en-US');
    if (!groups.has(key)) groups.set(key, { english, values: new Set(), categories: new Set() });
    groups.get(key).values.add(chinese);
    const category = String(term.category || '');
    groups.get(key).categories.add(category);
    const addCategory = (source) => {
      const categoryKey = `${category}\0${source.toLocaleLowerCase('en-US')}`;
      if (!categoryGroups.has(categoryKey)) categoryGroups.set(categoryKey, { source, category, values: new Set() });
      categoryGroups.get(categoryKey).values.add(chinese);
    };
    addCategory(english);
    for (const alias of term.aliases || []) {
      const aliasText = String(alias || '').trim();
      if (!aliasText) continue;
      const aliasKey = aliasText.toLocaleLowerCase('en-US');
      if (!groups.has(aliasKey)) groups.set(aliasKey, { english: aliasText, values: new Set(), categories: new Set() });
      groups.get(aliasKey).values.add(chinese);
      groups.get(aliasKey).categories.add(String(term.category || ''));
      addCategory(aliasText);
    }
  }
  const unambiguousTerms = [...groups.values()].filter((term) => term.values.size === 1);
  const exact = new Map(unambiguousTerms.map((term) => [term.english.toLocaleLowerCase('en-US'), [...term.values][0]]));
  const categoryExact = new Map([...categoryGroups.values()]
    .filter((term) => term.values.size === 1)
    .map((term) => [`${term.category}\0${term.source.toLocaleLowerCase('en-US')}`, [...term.values][0]]));
  const termsByLength = unambiguousTerms
    .filter((term) => {
      if (term.english.length < 3) return false;
      const wordCount = (term.english.match(/[\p{L}\p{N}]+/gu) || []).length;
      return wordCount >= 2 || /\d/.test(term.english);
    })
    .map((term) => ({ english: term.english, chinese: [...term.values][0] }))
    .sort((a, b) => b.english.length - a.english.length);
  return { termsByLength, exact, categoryExact };
}

const termIndex = buildTermIndex(glossary.terms);

function glossarySubstitute(value, makeTokens = false) {
  const source = String(value || '');
  const exact = termIndex.exact.get(source.trim().toLocaleLowerCase('en-US'));
  if (exact) return { text: exact, tokens: [], full: true };
  const matches = [];
  const upper = source.toLocaleUpperCase('en-US');
  for (const term of termIndex.termsByLength) {
    const needle = term.english.toLocaleUpperCase('en-US');
    let at = 0;
    while ((at = upper.indexOf(needle, at)) !== -1) {
      const end = at + needle.length;
      if ((at === 0 || !/[A-Za-z0-9]/.test(source[at - 1]))
        && (end === source.length || !/[A-Za-z0-9]/.test(source[end]))) {
        matches.push({ start: at, end, chinese: term.chinese, length: needle.length });
      }
      at = end;
    }
  }
  matches.sort((a, b) => a.start - b.start || b.length - a.length);
  const chosen = [];
  let cursor = 0;
  for (const match of matches) {
    if (match.start < cursor) continue;
    chosen.push(match);
    cursor = match.end;
  }
  if (!chosen.length) return { text: source, tokens: [], full: false };
  const tokens = [];
  let result = '';
  cursor = 0;
  for (let index = 0; index < chosen.length; index++) {
    const match = chosen[index];
    result += source.slice(cursor, match.start);
    if (makeTokens) {
      const token = `SHIPTERM${String(index + 1).padStart(5, '0')}QZ`;
      tokens.push({ token, value: match.chinese });
      result += token;
    } else result += match.chinese;
    cursor = match.end;
  }
  result += source.slice(cursor);
  return { text: result, tokens, full: !/[A-Za-z]{2,}/.test(result.replace(/SHIPTERM\d{5}QZ/g, '')) };
}

function localize(value, category = '') {
  const source = String(value || '').trim();
  if (!source || isPlaceholder(source)) return '';
  const categoryTranslation = category && termIndex.categoryExact.get(`${category}\0${source.toLocaleLowerCase('en-US')}`);
  if (categoryTranslation) return categoryTranslation;
  const direct = termIndex.exact.get(source.toLocaleLowerCase('en-US'));
  if (direct) return direct;
  if (translated[source]?.trim()) return translated[source].trim();
  return glossarySubstitute(source).text;
}

function addCandidate(value) {
  const text = String(value || '').trim();
  if (text && !isPlaceholder(text) && /[A-Za-z]/.test(text)
    && !/^[A-Z0-9][A-Z0-9._/-]*$/.test(text)
    && !/^[A-Z]{1,5}-\d+[A-Za-z0-9]*$/.test(text)) uniqueTexts.add(text);
}

for (const ship of ships) {
  const shortName = displayShipName(ship);
  if (!termIndex.categoryExact.has(`舰船与载具\0${shortName.toLocaleLowerCase('en-US')}`)) addCandidate(shortName);
  addCandidate(ship.Manufacturer?.Name);
  if (!termIndex.categoryExact.has(`舰船职业分类\0${String(ship.Career || '').toLocaleLowerCase('en-US')}`)) addCandidate(ship.Career);
  if (!termIndex.categoryExact.has(`舰船定位\0${String(ship.Role || '').toLocaleLowerCase('en-US')}`)) addCandidate(ship.Role);
  for (const item of ship.Loadout || []) {
    addCandidate(item.Name);
    addCandidate(item.ManufacturerName);
    const typeLabel = String(item.Type || '').split('.')[0].replace(/([a-z])([A-Z])/g, '$1 $2');
    addCandidate(typeLabel);
  }
  for (const weapon of ship.Weaponry?.FixedWeapons?.Weapons || []) addCandidate(weapon.Name);
}

function protectedText(value) {
  const result = glossarySubstitute(value, true);
  const tokens = [...result.tokens];
  const text = result.text.replace(/\b(?:Mk\s+(?:[IVX]+|\d+)|[A-Z0-9]{1,8}(?:-[A-Z0-9]{1,8})+|[A-Z]{1,3}\d{1,3}[A-Z]?|\d{2,4}[a-z])\b/g, (identifier) => {
    const token = `SHIPTERM${String(tokens.length + 1).padStart(5, '0')}QZ`;
    tokens.push({ token, value: identifier });
    return token;
  });
  const hasUntranslatedEnglish = /[A-Za-z]{2,}/.test(text.replace(/SHIPTERM\d{5}QZ/g, ''));
  return { text, tokens, needsModel: hasUntranslatedEnglish };
}

const translationTasks = [...uniqueTexts].filter((text) => {
  if (termIndex.exact.has(text.toLocaleLowerCase('en-US'))) return false;
  if (translated[text]?.trim()) return false;
  return protectedText(text).needsModel;
}).map((original, index) => ({
  index,
  original,
  language: /\b(?:Groupe|Nouveau|Paradigme)\b/i.test(original) ? 'fr' : 'en',
  ...protectedText(original),
  translation: '',
}));

const norm = (value) => String(value || '').toLocaleLowerCase('en-US').replace(/[^a-z0-9]/g, '');
const cargoById = new Map(cargo.ships.map((ship) => [norm(ship.id), ship]));
const cargoByName = new Map();
for (const ship of cargo.ships) {
  for (const name of [ship.name, ship.nameZh]) {
    const key = norm(name).replace(/^aegis/, 'aegs');
    if (key && !cargoByName.has(key)) cargoByName.set(key, ship);
  }
}

function findModel(ship) {
  const className = String(ship.ClassName || '');
  const underscore = className.indexOf('_');
  const classTail = underscore >= 0 ? className.slice(underscore + 1) : className;
  const byClass = cargoById.get(norm(classTail)) || cargoById.get(norm(className));
  if (byClass) return byClass;
  const key = norm(ship.Name).replace(/^aegis/, 'aegs');
  return cargoByName.get(key) || null;
}

const number = (value) => Number.isFinite(Number(value)) ? Number(value) : null;
const componentType = (value) => String(value || '').split('.')[0].replace(/([a-z])([A-Z])/g, '$1 $2').trim();
function compactEquipment(ship) {
  const groups = new Map();
  for (const item of ship.Loadout || []) {
    const name = String(item.Name || '').trim();
    if (isPlaceholder(name)) continue;
    const type = componentType(item.Type);
    const size = number(item.InstalledSize);
    const key = [type, name, size ?? ''].join('|');
    const row = groups.get(key) || {
      type,
      typeZh: localize(type),
      name,
      nameZh: localize(name),
      maker: isPlaceholder(item.ManufacturerName) ? '' : String(item.ManufacturerName).trim(),
      makerZh: isPlaceholder(item.ManufacturerName) ? '' : localize(item.ManufacturerName),
      size,
      count: 0,
    };
    row.count++;
    groups.set(key, row);
  }
  return [...groups.values()].sort((a, b) => a.typeZh.localeCompare(b.typeZh, 'zh-CN') || a.nameZh.localeCompare(b.nameZh, 'zh-CN'));
}

function makeRecord(ship) {
  const flight = ship.FlightCharacteristics?.IFCS || ship.FlightCharacteristics || {};
  const weaponry = ship.Weaponry || {};
  const fixedWeapons = weaponry.FixedWeapons || {};
  const shields = ship.ShieldsTotal || {};
  const armor = ship.Armor || {};
  const propulsion = ship.Propulsion || {};
  const quantum = ship.QuantumTravel || {};
  const insurance = ship.Insurance || {};
  const model = findModel(ship);
  const modelExists = model?.modelUrl && existsSync(join(root, model.modelUrl.replace(/^\//, '').replaceAll('/', '\\')));
  const cargoScu = typeof ship.Cargo === 'number' ? ship.Cargo
    : number(ship.Cargo?.Capacity ?? ship.Cargo?.SCU ?? ship.CargoGrids?.reduce((sum, grid) => sum + (number(grid.SCU) || 0), 0));
  return {
    id: ship.UUID,
    className: ship.ClassName,
    name: String(ship.Name || ship.ClassName || ''),
    displayName: displayShipName(ship),
    nameZh: localize(displayShipName(ship), '舰船与载具'),
    manufacturer: ship.Manufacturer?.Name || '',
    manufacturerZh: localize(ship.Manufacturer?.Name),
    manufacturerCode: ship.Manufacturer?.Code || '',
    career: ship.Career || '',
    careerZh: localize(ship.Career, '舰船职业分类'),
    role: ship.Role || '',
    roleZh: localize(ship.Role, '舰船定位'),
    size: number(ship.Size),
    crew: number(ship.Crew),
    dimensions: { length: number(ship.Length), width: number(ship.Width), height: number(ship.Height) },
    cargoScu,
    health: number(ship.Health),
    shields: {
      hp: number(shields.Hp),
      regen: number(shields.RegenRaw ?? shields.Regen),
      regenerationTime: number(shields.RegenerationTime),
      resistance: shields.Resistance || {},
    },
    armor: {
      hp: number(armor.Health),
      damageMultipliers: armor.DamageMultipliers || {},
      resistanceMultipliers: armor.ResistanceMultipliers || {},
    },
    flight: {
      scmSpeed: number(flight.ScmSpeed),
      maxSpeed: number(flight.MaxSpeed),
      boostForward: number(flight.BoostSpeedForward),
      boostBackward: number(flight.BoostSpeedBackward),
      pitch: number(ship.Agility?.Pitch ?? flight.Pitch),
      yaw: number(ship.Agility?.Yaw ?? flight.Yaw),
      roll: number(ship.Agility?.Roll ?? flight.Roll),
      acceleration: ship.Agility?.Acceleration || {},
    },
    propulsion: {
      fuelCapacity: number(propulsion.FuelCapacity),
      fuelIntakeRate: number(propulsion.FuelIntakeRate),
      fuelUsage: propulsion.FuelUsage || {},
      thrustCapacity: propulsion.ThrustCapacity || {},
      maneuveringTimeTillEmpty: number(propulsion.ManeuveringTimeTillEmpty),
    },
    quantum: {
      fuelCapacity: number(quantum.FuelCapacity),
      range: number(quantum.Range),
      speed: number(quantum.Speed),
      spoolTime: number(quantum.SpoolTime),
      routeTime: number(quantum.PortOlisarToArcCorpTime),
      routeFuel: number(quantum.PortOlisarToArcCorpFuel),
    },
    weaponry: {
      dps: number(fixedWeapons.DpsTotal ?? weaponry.PilotDps),
      sustainedDps: number(fixedWeapons.SustainedDpsTotal ?? weaponry.PilotSustainedDps),
      alpha: number(fixedWeapons.AlphaTotal ?? weaponry.PilotAlpha),
      missiles: number(weaponry.Missiles?.Count),
      missileDamage: number(weaponry.Missiles?.Damage?.Total),
      weapons: (fixedWeapons.Weapons || []).map((weapon) => ({
        name: weapon.Name || weapon.ClassName || '',
        nameZh: localize(weapon.Name || weapon.ClassName),
        dps: number(weapon.Dps),
        sustainedDps: number(weapon.SustainedDps),
        alpha: number(weapon.Alpha),
      })),
    },
    insurance: {
      standardClaimTime: number(insurance.StandardClaimTime),
      expeditedClaimTime: number(insurance.ExpeditedClaimTime),
      expeditedCost: number(insurance.ExpeditedCost),
    },
    equipment: compactEquipment(ship),
    model: modelExists ? {
      url: model.modelUrl,
      key: model.modelKey,
      revision: model.modelRevision || '',
      triangles: number(model.modelTriangles),
      calibration: model.calibration || null,
    } : null,
  };
}

function stableSerialize(value) {
  if (Array.isArray(value)) return `[${value.map(stableSerialize).join(',')}]`;
  if (!value || typeof value !== 'object') return JSON.stringify(value);
  return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableSerialize(value[key])}`).join(',')}}`;
}

function duplicateSignature(record) {
  const comparable = { ...record };
  // UUID and internal class names distinguish source rows, but do not make a
  // second user-visible ship when every displayed datum and model is identical.
  delete comparable.id;
  delete comparable.className;
  return stableSerialize(comparable);
}

function recordSourceNoise(record) {
  return (record.className.match(/_(?:Tier_\d+|Display|TEMP(?:_|$)|Boarded(?:_|$)|TSG(?:_|$)|FW_\d+|BIS\d*|GS(?:_|$)|Collector(?:_|$)|Plat(?:_|$))/gi) || []).length;
}

function deduplicateRecords(records) {
  const bySignature = new Map();
  for (const record of records) {
    const key = duplicateSignature(record);
    const existing = bySignature.get(key);
    if (!existing || recordSourceNoise(record) < recordSourceNoise(existing)) bySignature.set(key, record);
  }
  return [...bySignature.values()];
}

const sourceRecords = ships.map(makeRecord);
const deduplicatedRecords = deduplicateRecords(sourceRecords);
const duplicateRecordsMerged = sourceRecords.length - deduplicatedRecords.length;
const records = deduplicatedRecords.sort((a, b) => (a.nameZh || a.name).localeCompare(b.nameZh || b.name, 'zh-CN'));
const unresolvedTexts = [...uniqueTexts].filter((text) => {
  if (termIndex.exact.has(text.toLocaleLowerCase('en-US')) || translated[text]?.trim()) return false;
  const result = glossarySubstitute(text);
  return /[A-Za-z]{2}/.test(result.text.replace(/SHIPTERM\d{5}QZ/g, ''));
});
const output = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  source: sourceUrl,
  sourceBytes: sourceBytes.byteLength,
  stats: {
    sourceRecords: sourceRows.length,
    sourceSpacecraftRecords: sourceRecords.length,
    spacecraftRecords: records.length,
    duplicateRecordsMerged,
    modeledRecords: records.filter((ship) => ship.model).length,
    uniqueModels: new Set(records.map((ship) => ship.model?.key).filter(Boolean)).size,
    untranslatedStrings: unresolvedTexts.length,
  },
  ships: records,
};

if (process.argv.includes('--prepare-translations')) {
  const taskData = {
    schemaVersion: 1,
    source: sourceUrl,
    generatedAt: new Date().toISOString(),
    instructions: '术语表命中的专有词已替换为保护标记；只用 Edge 本地 Translator 翻译待译部分，保存后重新运行准备舰船数据.mjs。',
    stats: { uniqueStrings: uniqueTexts.size, exactGlossary: [...uniqueTexts].filter((text) => termIndex.exact.has(text.toLocaleLowerCase('en-US'))).length, queued: translationTasks.length },
    rows: translationTasks,
  };
  const temporary = `${taskPath}.tmp`;
  await writeFile(temporary, JSON.stringify(taskData), 'utf8');
  await rename(temporary, taskPath);
  console.log(JSON.stringify({ taskPath, ...taskData.stats }));
} else {
  const temporary = `${outputPath}.tmp`;
  await writeFile(temporary, JSON.stringify(output), 'utf8');
  await rename(temporary, outputPath);
  console.log(JSON.stringify({ outputPath, bytes: Buffer.byteLength(JSON.stringify(output)), ...output.stats,
    untranslated: unresolvedTexts.slice(0, 30) }));
}
