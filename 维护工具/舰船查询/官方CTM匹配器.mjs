import crypto from 'node:crypto';

const normalize = (value) => String(value || '').toLocaleLowerCase('en-US').replace(/[^a-z0-9]/g, '');
const manufacturerPrefixes = [
  'aegis dynamics', 'aegis', 'aegs', 'anvil aerospace', 'anvil', 'anvl', 'argo astronautics', 'argo',
  'aopoa', 'xian', 'banu souli', 'banu', 'crusader industries', 'crusader', 'crus', 'consolidated outland',
  'consolidated', 'cnou', 'drake interplanetary', 'drake', 'drak', 'esperia', 'gatac manufacture', 'gatac',
  'greycat industrial', 'greycat', 'grin', 'kruger intergalactic', 'kruger', 'krig', 'mirai', 'misc',
  'musashi industrial and starflight concern', 'origin jumpworks', 'origin', 'orig', 'roberts space industries',
  'rsi', 'tumbril land systems', 'tumbril', 'tmbl', 'vanduul',
].map(normalize).sort((a, b) => b.length - a.length);

const sourceAliases = new Map([
  ['600i', '600i Explorer'],
  ['600i 2951 BIS', '600i Explorer'],
  ['600i Executive Edition', '600i Explorer'],
  ['HM6 Ballista', 'Ballista'],
  ['HM6 Ballista Snowblind', 'Ballista Snowblind'],
  ['HM6 Ballista Dunestalker', 'Ballista Dunestalker'],
  ['HM6 Centurion', 'Centurion'],
  ['HM6 Spartan', 'Spartan'],
  ['ATLS Orange Line', 'ATLS'],
  ['ATLS Cool Metal Color', 'ATLS'],
  ['ATLS Snowland Color', 'ATLS'],
  ['ATLS GEO IKTI', 'ATLS GEO'],
  ['ATLS IKTI', 'ATLS'],
  ['ATLS IKTI Akuma', 'ATLS'],
  ['ATLS IKTI Rad', 'ATLS'],
  ['Nox Wikelo Special', 'Nox'],
]);

const suffixes = [
  /\s+wikelo\b.*$/i,
  /\s+teach'?s\s+special\b.*$/i,
  /\s+pyam\s+exec\b.*$/i,
  /\s+alliance\b.*$/i,
  /\s+limited\b.*$/i,
  /\s+executive\s+edition\b.*$/i,
  /\s+\d{4}\s+bis\b.*$/i,
  /\s+\d{4}\s+best\s+in\s+show\s+edition\b.*$/i,
  /\s+best\s+in\s+show\s+edition\b.*$/i,
  /\s+dunlevy\b.*$/i,
  /\s+starlifter\b.*$/i,
  /\s+interceptor\b.*$/i,
  /\s+rescue\b.*$/i,
  /\s+emerald\b.*$/i,
  /\s+pirate\b.*$/i,
];

function stripManufacturer(value) {
  let candidate = String(value || '').trim();
  for (const prefix of manufacturerPrefixes) {
    const compact = normalize(candidate);
    if (compact.startsWith(prefix) && compact.length > prefix.length) {
      const match = candidate.match(/^[\p{L}\p{N}.&' -]+/u)?.[0] || '';
      const firstWords = match.split(/\s+/);
      let prefixText = '';
      for (const word of firstWords) {
        prefixText = prefixText ? `${prefixText} ${word}` : word;
        if (normalize(prefixText) === prefix) {
          candidate = candidate.slice(prefixText.length).replace(/^\s*[-–—:]?\s*/, '');
          break;
        }
      }
      if (normalize(candidate) !== compact) break;
    }
  }
  candidate = candidate.replace(/^(?:HM6|C\.\s*O\.)\s*/i, '');
  return candidate.trim();
}

function sourceCandidate(ship) {
  const raw = String(ship.displayName || ship.name || ship.Name || ship.ClassName || '').trim();
  const manufacturer = ship.Manufacturer?.Name || ship.manufacturer || '';
  const code = ship.Manufacturer?.Code || ship.manufacturerCode || '';
  let candidate = raw;
  for (const prefix of [manufacturer, code, String(manufacturer).split(/\s+/)[0]]) {
    if (!prefix) continue;
    const escaped = String(prefix).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const expression = new RegExp(`^${escaped}(?=$|\\s|[-–—:])\\s*[-–—:]?\\s*`, 'i');
    if (expression.test(candidate)) {
      candidate = candidate.replace(expression, '').trim();
      break;
    }
  }
  return stripManufacturer(candidate);
}

export function createOfficialCtmMatcher(manifest) {
  const models = manifest.models.map((model) => ({
    ...model,
    key: model.key || crypto.createHash('sha256').update(model.url).digest('hex').slice(0, 24),
  }));
  const byName = new Map();
  for (const model of models) {
    for (const officialName of model.shipNames || []) {
      for (const candidate of [officialName, stripManufacturer(officialName)]) {
        const key = normalize(candidate);
        if (!key) continue;
        const urls = byName.get(key) || new Set();
        urls.add(model.url);
        byName.set(key, urls);
      }
    }
  }
  const unique = (name) => {
    const urls = byName.get(normalize(name));
    return urls?.size === 1 ? [...urls][0] : null;
  };
  const explicitTargets = new Map([...sourceAliases].map(([source, target]) => [normalize(source), target]));
  return {
    models,
    resolveUrl(ship) {
      const candidate = sourceCandidate(ship);
      const normalized = normalize(candidate);
      const explicitTarget = explicitTargets.get(normalized);
      if (explicitTarget) return unique(explicitTarget);
      const direct = unique(candidate);
      if (direct) return direct;
      let aliased = candidate;
      if (/^comustang/i.test(aliased) || /^conomad/i.test(aliased)) aliased = aliased.slice(2);
      if (/^vanduul/i.test(aliased)) aliased = aliased.slice('vanduul'.length);
      const aliasMatch = unique(aliased);
      if (aliasMatch) return aliasMatch;
      for (const suffix of suffixes) {
        const simplified = candidate.replace(suffix, '').trim();
        if (simplified === candidate) continue;
        const match = unique(simplified);
        if (match) return match;
      }
      return null;
    },
    getByUrl(url) { return models.find((model) => model.url === url) || null; },
    getByKey(key) { return models.find((model) => model.key === key) || null; },
  };
}
