import fs from 'node:fs';
import path from 'node:path';

const project = path.resolve(import.meta.dirname, '..');
const workspace = path.resolve(project, '..', '..');
const auditPath = path.join(workspace, '星图重建', '审计', '星图资产审计清单.json');
const audit = JSON.parse(fs.readFileSync(auditPath, 'utf8'));
const catalogPath = path.join(project, '数据', 'starmap-catalog.json');
const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
const outputPath = path.join(project, '数据', 'location-localization-overrides.json');
const iniPath = path.join(workspace, '_本地化源', 'global.ini');
const recordsDir = audit.summary.sources.recordsSourceDir;

function parseIni(text) {
  const entries = new Map();
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith(';') || trimmed.startsWith('#')) continue;
    const equals = line.indexOf('=');
    if (equals < 1) continue;
    const key = line.slice(0, equals).split(',')[0].trim().toLocaleLowerCase('en-US');
    if (key) entries.set(key, line.slice(equals + 1).trim());
  }
  return entries;
}

const ini = parseIni(fs.readFileSync(iniPath, 'utf8'));
const overrides = new Map();
const asciiOnly = value => Boolean(value) && /^[\x00-\x7f]+$/.test(value);
const xmlAttribute = (xml, key) => xml.match(new RegExp(`(?:^|\\s)${key}="([^"]*)"`))?.[1] ?? null;
const objectByUuid = new Map(catalog.objects.filter(object => object.uuid).map(object => [String(object.uuid).toLowerCase(), object]));

function readAuthoritativeTranslation(object) {
  if (!object?.uuid || !object.recordPath) return null;
  const relative = String(object.recordPath).replace(/^starmap[\\/]/i, '');
  const recordFile = path.join(recordsDir, relative);
  if (!fs.existsSync(recordFile)) return null;
  const xml = fs.readFileSync(recordFile, 'utf8');
  const key = xmlAttribute(xml, 'name')?.replace(/^@/, '');
  if (!key) return null;
  const value = ini.get(key.toLocaleLowerCase('en-US'));
  if (!value || /^<=\s*UNINITIALIZED\s*=>$/.test(value) || /^\$%\//.test(value)) return null;
  return { key, value };
}

// Keep prior verified entries so running the overlay generator again is idempotent.
if (fs.existsSync(outputPath)) {
  const previous = JSON.parse(fs.readFileSync(outputPath, 'utf8'));
  for (const entry of previous.overrides ?? []) {
    const object = objectByUuid.get(String(entry.uuid).toLowerCase());
    const verified = readAuthoritativeTranslation(object);
    if (!verified || object.recordPath !== entry.sourceRecordPath || verified.key !== entry.sourceKey || verified.value !== entry.nameZh) continue;
    overrides.set(String(entry.uuid).toLowerCase(), entry);
  }
}

for (const object of catalog.objects) {
  if (!object.uuid || !object.recordPath || !asciiOnly(object.nameZh)) continue;
  const localized = readAuthoritativeTranslation(object);
  if (!localized) continue;
  overrides.set(String(object.uuid).toLowerCase(), {
    uuid: object.uuid,
    name: object.name,
    previousNameZh: object.nameZh,
    nameZh: localized.value,
    sourceKey: localized.key,
    sourceRecordPath: object.recordPath,
  });
}

const rows = [...overrides.values()].sort((a, b) => a.uuid.localeCompare(b.uuid));
const output = {
  schema: 'starmap-rebuild.location-localization-overrides/1',
  sourceVersion: catalog.sourceVersion,
  sourceFile: '_本地化源/global.ini',
  method: '仅补充星图目录中仍为 ASCII 的地点名；通过 StarMapObject.name 的本地化键精确读取本地 global.ini。官方名称若本身是代号则保留代号。',
  count: rows.length,
  overrides: rows,
};
fs.writeFileSync(outputPath, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
console.log(JSON.stringify({ output: path.relative(project, outputPath), scanned: catalog.objects.filter(row => row.uuid && row.recordPath && asciiOnly(row.nameZh)).length, localized: rows.length, sourceVersion: catalog.sourceVersion }, null, 2));
