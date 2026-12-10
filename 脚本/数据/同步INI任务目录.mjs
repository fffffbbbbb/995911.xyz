import { createHash } from 'node:crypto';
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PRIVATE_DIR = join(ROOT, '_本地化源');
const SOURCE_PATH = join(PRIVATE_DIR, 'global.ini');
const SOURCE_STATE_PATH = join(PRIVATE_DIR, '来源状态.json');
const API_CACHE_PATH = join(PRIVATE_DIR, '任务API缓存.json');
const CATALOG_PATH = join(ROOT, '脚本', '数据', '任务目录.json');
const INI_URL = 'https://raw.githubusercontent.com/StarCitizenToolBox/LocalizationData/main/chinese_(simplified)/global.ini';
const API_URL = 'https://api.star-citizen.wiki/api/missions';
const HAS_CHINESE = /[\u3400-\u9fff]/;

const FIELD_SUFFIXES = [
  { kind: 'description', suffix: /_(?:longdescription|descriptionlong|shortdescription|descriptionshort|missiondescription|description|desc|briefing)(?:_(\d+))?$/i, priority: 5 },
  { kind: 'title', suffix: /_(?:longtitle|titlelong|shorttitle|titleshort|title)(?:_(\d+))?$/i, priority: 4 },
  { kind: 'objective', suffix: /_(?:objectives?|obj)(?:_(long|short|marker|endreason|description|text|title))?(?:_(\d+))?$|_(?:itinerary|tasklist|missionstep)(?:_(\d+))?$/i, priority: 2 },
];

const EXCLUDED_ID = [
  /^Badge_/i,
  /^BBT_/i,
  /^CFPvsHH_faction_/i,
  /^DefenseCon_(?:OutlawDisplay|VanduulDisplay)/i,
  /^Hints_/i,
  /^Debug_Text_/i,
  /^BountyHuntersGuild_RepUI_/i,
  /^Cheesecake_Blood_Terminal_/i,
  /^Journal_General_/i,
  /(?:^|_)JournalEntry(?:_|$)/i,
  /^notification_/i,
  /^mobiGlas_PlayerTrade_/i,
  /^Orison_DiscoverySpot_/i,
  /^FleetWeek\d*_(?:Dioramas|holoviewer)/i,
  /^IASI_Badge_Reward_/i,
  /^Test_/i,
  /(?:^|_)RewardRecord$/i,
  /^UI_/i,
];

const sha = (value) => createHash('sha256').update(value).digest('hex');

async function readJson(path, fallback) {
  try { return JSON.parse(await readFile(path, 'utf8')); } catch { return fallback; }
}

async function writeJson(path, value) {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

async function writeCatalogIfChanged(path, value) {
  const currentText = await readFile(path, 'utf8').catch(() => '');
  let current = null;
  try { current = currentText ? JSON.parse(currentText) : null; } catch {}
  const withoutTimestamp = (data) => {
    if (!data) return '';
    const copy = { ...data };
    delete copy.generatedAt;
    return JSON.stringify(copy);
  };
  if (current && withoutTimestamp(current) === withoutTimestamp(value)) {
    value.generatedAt = current.generatedAt || new Date().toISOString();
    const compact = JSON.stringify(value) + '\n';
    if (currentText === compact) return false;
    await writeFile(path, compact, 'utf8');
    return true;
  }
  value.generatedAt = new Date().toISOString();
  await writeFile(path, JSON.stringify(value) + '\n', 'utf8');
  return true;
}

async function syncIniSource() {
  const state = await readJson(SOURCE_STATE_PATH, {});
  const hasCachedSource = await access(SOURCE_PATH).then(() => true).catch(() => false);
  if (process.argv.includes('--offline')) {
    if (!hasCachedSource) throw new Error('没有本地缓存的 INI，无法离线重建目录。');
    console.log('使用本地缓存 INI 重建任务目录；未请求网络。');
    return state;
  }

  const headers = {};
  if (hasCachedSource && state.etag) headers['If-None-Match'] = state.etag;
  if (hasCachedSource && state.lastModified) headers['If-Modified-Since'] = state.lastModified;

  console.log('正在检查简体中文汉化组 INI…');
  const response = await fetch(INI_URL, { headers, signal: AbortSignal.timeout(150000) });
  if (response.status === 304 && hasCachedSource) return state;
  if (!response.ok) throw new Error('汉化源下载失败：HTTP ' + response.status);

  const source = await response.text();
  if (source.length < 1_000_000) throw new Error('INI 内容异常，拒绝覆盖已有数据。');
  const sourceHash = sha(source);
  if (hasCachedSource && state.sha256 === sourceHash) {
    const nextState = {
      ...state,
      etag: response.headers.get('etag') || state.etag || '',
      lastModified: response.headers.get('last-modified') || state.lastModified || '',
    };
    if (JSON.stringify(nextState) !== JSON.stringify(state)) await writeJson(SOURCE_STATE_PATH, nextState);
    return nextState;
  }

  await mkdir(PRIVATE_DIR, { recursive: true });
  await writeFile(SOURCE_PATH, source, 'utf8');

  const next = {
    url: INI_URL,
    etag: response.headers.get('etag') || '',
    lastModified: response.headers.get('last-modified') || '',
    sha256: sourceHash,
    bytes: Buffer.byteLength(source),
    syncedAt: new Date().toISOString(),
  };
  await writeJson(SOURCE_STATE_PATH, next);
  console.log('完整 INI 已同步：' + next.bytes.toLocaleString('zh-CN') + ' 字节');
  return next;
}

function parseIni(source) {
  const entries = new Map();
  for (const rawLine of source.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';') || line.startsWith('#') || line.startsWith('[')) continue;
    const match = line.match(/^([^=,]+)(?:,[^=]+)?=(.*)$/);
    if (!match) continue;
    const key = match[1].trim();
    let value = match[2].trim();
    if (value.length >= 2 && value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
    value = value.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\"/g, '"');
    if (key && value) entries.set(key, value);
  }
  return entries;
}

function classifyKey(key) {
  for (const field of FIELD_SUFFIXES) {
    const match = key.match(field.suffix);
    if (!match) continue;
    const base = key.slice(0, -match[0].length);
    return {
      kind: field.kind,
      base,
      subKind: field.kind === 'objective' ? (match[1] || '').toLowerCase() : '',
      index: field.kind === 'objective' ? (match[2] || match[3] || (match[1] && /^\d+$/.test(match[1]) ? match[1] : '')) : (match[1] || ''),
      priority: field.priority,
    };
  }
  return null;
}

function isPlaceholder(value) {
  const text = String(value || '').trim();
  return !text || /(?:任务)?小标题/i.test(text)
    || /^(?:\[?\s*(?:wip|ph)\s*\]?|标题|占位符|任务(?:标题|描述|说明)|(?:legal|illegal)\s*:\s*(?:mission\s*)?(?:title|description))$/i.test(text);
}

function isWipStub(title, description) {
  return /\bwip\b/i.test(title) && /\bwip\b/i.test(description)
    && description.length < 80 && /(?:描述|description)$/i.test(description);
}

function categoryFor(id, title, description) {
  const text = (id + ' ' + title + ' ' + description).toLowerCase();
  const categories = [
    ['赏金', /bounty|bhg|headhunter|赏金|悬赏|追捕/],
    ['运输与货运', /delivery|courier|haul|transport|freight|cargo|运输|货运|递送|运送/],
    ['救援与医疗', /rescue|medical|medic|aid|救援|医疗|救助/],
    ['打捞与回收', /salvage|recover|recovery|拾荒|打捞|回收|寻回/],
    ['调查与搜寻', /investigat|search|scan|locate|调查|搜寻|扫描|追踪/],
    ['采矿与采集', /mining|mine|resource|collect|gather|采矿|采集|收集|资源/],
    ['竞速与驾驶', /race|time.?trial|竞速|赛车|赛道/],
    ['战斗与安保', /combat|kill|assassin|defend|patrol|raid|security|assault|attack|战斗|击杀|刺杀|防守|巡逻|安保|袭击/],
    ['活动与任务链', /event|chapter|phase|finale|story|活动|章节|阶段|行动/],
  ];
  return categories.find(([, pattern]) => pattern.test(text))?.[0] || '其他任务';
}

function rewardFromIni(description) {
  const text = String(description || '');
  const lines = text.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  const explicitAmounts = lines.filter((line) =>
    /(reward|payout|paid|payment|earn|compensation|奖金|报酬|奖励|酬金|支付)/i.test(line)
    && /\d[\d,.]*\s*(?:a?UEC|UEC|credits?)/i.test(line));
  if (explicitAmounts.length) return explicitAmounts.join(' ').slice(0, 240);
  const variables = [...text.matchAll(/~mission\(([^)]+)\)/gi)].map((match) => match[1]);
  const rewardVariables = [...new Set(variables.filter((name) => /(?:reward|payout|payment|scrip|credit)/i.test(name)))];
  if (rewardVariables.some((name) => /scrip/i.test(name))) return '动态凭证数量由游戏任务填入（' + rewardVariables.join('、') + '）';
  if (rewardVariables.length) return '动态报酬由游戏任务填入（' + rewardVariables.join('、') + '）';
  const rewardTokens = lines.filter((line) => /\[(?:[^\]]*reward[^\]]*)\]/i.test(line));
  if (rewardTokens.length) return rewardTokens.join(' ').slice(0, 240);
  if (/(?:市场标准|标准合同|标准费率|按标准.*(?:报酬|费用)|standard (?:market )?(?:rate|payment|payout))/i.test(text)) {
    return '按任务标准结算，具体金额由游戏任务生成';
  }
  if (/(?:报酬|奖励|酬金|支付|payout|payment|reward)/i.test(text)) return '说明提到报酬，但 INI 未提供实例金额';
  return 'INI 未提供实例金额；具体报酬需查看游戏任务';
}

function extractDynamicFields(text) {
  const matches = [...String(text || '').matchAll(/~mission\(([^)]+)\)/gi)];
  const groups = new Map();
  const add = (kind, token) => {
    const current = groups.get(kind) || new Set();
    current.add(token.trim());
    groups.set(kind, current);
  };

  for (const match of matches) {
    const token = match[1].trim();
    const name = token.toLowerCase();
    const root = name.split('|')[0];
    if (/^(?:location\d*|destination\d*|pickup\d*|dropoff\d*|returnlocation|route|depth|lagrangelocation)(?:\||$)/.test(name)) add('地点', token);
    else if (/(?:scripamount|paymentamount|payout|reward|creditamount)/i.test(name)) add('报酬', token);
    else if (/(?:targetname|ambush|^target(?:\||$))/i.test(name)) add('任务目标', token);
    else if (/(?:killcount|itemstodestroy|checkpointcount|destroyprobeamount|^amount$|^total$|^progress$|^timed$|^count$|itemsneeded|remaining)/i.test(name)) add('目标进度', token);
    else if (/^(?:item|ship|resourcetype|mineabletype|system|danger|contractor)/i.test(root)) add('任务参数', token);
  }

  return [...groups.entries()].map(([kind, variables]) => ({ kind, variables: [...variables] }));
}

function normalizedIndex(index) {
  return index ? String(Number.parseInt(index, 10)) : '';
}

function bestField(items) {
  return [...items].sort((a, b) => b.priority - a.priority || b.value.length - a.value.length)[0] || null;
}

function uniqueIndexedFields(items) {
  const byIndex = new Map();
  for (const item of items) {
    const index = normalizedIndex(item.index);
    const previous = byIndex.get(index);
    if (!previous || item.priority > previous.priority
      || (item.priority === previous.priority && item.value.length > previous.value.length)) byIndex.set(index, item);
  }
  return [...byIndex.values()];
}

function extractTasks(entries) {
  const groups = new Map();
  for (const [key, value] of entries) {
    if (!HAS_CHINESE.test(value)) continue;
    const field = classifyKey(key);
    if (!field || !field.base || EXCLUDED_ID.some((pattern) => pattern.test(field.base))) continue;
    const group = groups.get(field.base) || { id: field.base, titleFields: [], descriptionFields: [], objectives: [] };
    if (field.kind === 'objective') {
      group.objectives.push({ key, value, index: field.index, subKind: field.subKind });
    } else {
      const fieldName = field.kind === 'title' ? 'titleFields' : 'descriptionFields';
      group[fieldName].push({ key, value, index: field.index, priority: field.priority });
    }
    groups.set(field.base, group);
  }

  const tasks = [];
  for (const group of groups.values()) {
    const titleFields = uniqueIndexedFields(group.titleFields);
    const descriptionFields = uniqueIndexedFields(group.descriptionFields);
    const indexedDescriptions = descriptionFields.filter((item) => item.index);
    const indexedTitles = titleFields.filter((item) => item.index);
    let variants;

    if (indexedDescriptions.length) {
      variants = indexedDescriptions.map((description) => {
        const index = normalizedIndex(description.index);
        const title = titleFields.find((item) => item.index && normalizedIndex(item.index) === index)
          || bestField(titleFields.filter((item) => !item.index))
          || (titleFields.length === 1 ? titleFields[0] : null);
        return title ? { id: group.id + '_' + index, title, description } : null;
      }).filter(Boolean);
    } else if (indexedTitles.length > 1) {
      const description = bestField(descriptionFields);
      variants = indexedTitles.map((title) => ({
        id: group.id + '_' + normalizedIndex(title.index), title, description,
      }));
    } else {
      variants = [{ id: group.id, title: bestField(titleFields), description: bestField(descriptionFields) }];
    }

    const objectives = group.objectives
      .filter((item) => !isPlaceholder(item.value))
      .sort((a, b) => a.key.localeCompare(b.key, 'en', { numeric: true }))
      .map((item) => ({ key: item.key, value: item.value.trim(), kind: item.subKind || 'step' }));

    for (const variant of variants) {
      const title = variant.title?.value?.trim() || '';
      const description = variant.description?.value?.trim() || '';
      if (!title || isPlaceholder(title) || (!description && !objectives.length)
        || isWipStub(title, description)) continue;
      if (isPlaceholder(description) && !objectives.length) continue;

      const status = /\bWIP\b|\[PH\]/i.test(title + '\n' + description) ? '待完善' : '';
      const cleanDescription = isPlaceholder(description) ? '' : description;
      const sourceText = [cleanDescription, ...objectives.map((item) => item.value)].join('\n');
      tasks.push({
        id: variant.id,
        title,
        description: cleanDescription,
        objectives: objectives.map((item) => ({ kind: item.kind, text: item.value })),
        dynamicFields: extractDynamicFields(sourceText),
        category: categoryFor(group.id, title, cleanDescription),
        reward: rewardFromIni(sourceText),
        status,
        sourceKeys: {
          title: variant.title.key,
          description: variant.description?.key || '',
          objectives: objectives.map((item) => item.key),
        },
      });
    }
  }

  tasks.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN') || a.id.localeCompare(b.id));
  return tasks;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchJsonWithRetry(url, attempts = 4) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      const response = await fetch(url, {
        headers: { Accept: 'application/json', 'User-Agent': '995911-mission-catalog/1.0' },
        signal: AbortSignal.timeout(60000),
      });
      if (response.ok) return await response.json();
      const retryable = response.status === 408 || response.status === 425
        || response.status === 429 || response.status >= 500;
      if (!retryable) throw new Error(`任务 API 返回 HTTP ${response.status}`);
      const retryAfter = Number(response.headers.get('retry-after'));
      lastError = new Error(`任务 API 返回 HTTP ${response.status}`);
      if (attempt < attempts) await sleep(Number.isFinite(retryAfter) && retryAfter > 0
        ? Math.min(retryAfter * 1000, 15000) : Math.min(1000 * (2 ** (attempt - 1)), 12000));
    } catch (error) {
      lastError = error;
      if (attempt < attempts) await sleep(Math.min(1000 * (2 ** (attempt - 1)), 12000));
    }
  }
  throw lastError || new Error('任务 API 暂时无法访问');
}

async function fetchMissionApi() {
  const cached = await readJson(API_CACHE_PATH, null);
  if (process.argv.includes('--offline')) {
    if (!cached || !Array.isArray(cached.records) || !cached.records.length) {
      throw new Error('没有本地缓存的任务 API 数据，无法离线生成融合目录。');
    }
    return { ...cached, stale: true };
  }

  try {
    const records = [];
    let lastPage = 1;
    let expectedTotal = 0;
    for (let page = 1; page <= lastPage; page++) {
      const url = new URL(API_URL);
      url.searchParams.set('page[size]', '200');
      url.searchParams.set('page[number]', String(page));
      url.searchParams.set('filter[grouped]', 'true');
      const payload = await fetchJsonWithRetry(url.toString());
      if (!Array.isArray(payload?.data) || !Number.isInteger(payload?.meta?.last_page)
        || !Number.isInteger(payload?.meta?.total)) {
        throw new Error(`任务 API 第 ${page} 页的数据格式不正确。`);
      }
      if (page === 1) {
        lastPage = payload.meta.last_page;
        expectedTotal = payload.meta.total;
      }
      if (payload.meta.last_page !== lastPage || payload.meta.total !== expectedTotal) {
        throw new Error('任务 API 分页期间总数发生变化，拒绝拼接不完整目录。');
      }
      records.push(...payload.data);
      if (page < lastPage) await sleep(250);
    }
    if (!records.length || records.length !== expectedTotal) {
      throw new Error(`任务 API 目录不完整：收到 ${records.length} / ${expectedTotal} 条。`);
    }
    const versions = [...new Set(records.map((item) => item.version || item.game_version).filter(Boolean))];
    if (versions.length > 1) throw new Error('任务 API 分页混入多个游戏版本，拒绝发布。');
    const result = {
      source: API_URL,
      version: versions[0] || '',
      total: records.length,
      fetchedAt: new Date().toISOString(),
      records,
    };
    await writeJson(API_CACHE_PATH, result);
    return { ...result, stale: false };
  } catch (error) {
    if (cached && Array.isArray(cached.records) && cached.records.length) {
      console.warn('任务 API 更新失败，暂用上次成功缓存：' + error.message);
      return { ...cached, stale: true, refreshError: error.message };
    }
    throw error;
  }
}

const MATCH_STOP_WORDS = new Set([
  'pu', 'mission', 'missions', 'task', 'tasks', 'contract', 'contracts',
  'title', 'longtitle', 'shorttitle', 'description', 'desc', 'briefing',
  'objective', 'objectives', 'obj', 'long', 'short', 'text', 'step',
]);
const DIFFICULTY_ALIASES = new Map([
  ['h', 'hard'], ['vh', 'veryhard'], ['m', 'medium'],
  ['e', 'easy'], ['ve', 'veryeasy'], ['s', 'super'],
]);
const MATCH_CONTEXT_ALIASES = new Map([
  ['hh', 'headhunter'], ['headhunter', 'headhunter'], ['headhunters', 'headhunter'],
  ['cfp', 'citizensforprosperity'], ['citizensforprosperity', 'citizensforprosperity'],
  ['xt', 'xenothreat'], ['xenothreat', 'xenothreat'],
  ['bhg', 'bountyhuntersguild'], ['bountyhuntersguild', 'bountyhuntersguild'],
  ['eckhart', 'eckhart'], ['eckhartsecurity', 'eckhart'],
  ['shubin', 'shubin'], ['shubininterstellar', 'shubin'],
  ['cleanair', 'cleanair'], ['bitzeros', 'bitzeros'],
  ['northrock', 'northrock'], ['northrockservicegroup', 'northrock'],
  ['hockrow', 'hockrow'], ['hockrowagency', 'hockrow'],
  ['vaughn', 'vaughn'], ['ruto', 'ruto'],
  ['klim', 'klim'], ['wallaceklim', 'klim'],
  ['rayari', 'rayari'], ['rayariinc', 'rayari'], ['covalex', 'covalex'],
  ['wikelo', 'wikelo'], ['thecollector', 'wikelo'],
  ['intersec', 'intersec'], ['intersecdefensesolutions', 'intersec'], ['ids', 'intersec'],
  ['redwind', 'redwind'], ['redwindlinehaul', 'redwind'],
  ['battaglia', 'battaglia'], ['reccobattaglia', 'battaglia'],
  ['uwc', 'uwc'], ['unitedwayfarersclub', 'uwc'],
  ['ninetails', 'ninetails'],
]);
const MATCH_CONTEXT_FACTIONS = new Set(MATCH_CONTEXT_ALIASES.values());
const MATCH_CONTEXT_DIFFICULTIES = new Set(DIFFICULTY_ALIASES.values());
const MATCH_CONTEXT_STOP_TOKENS = new Set([
  'a', 'an', 'and', 'the', 'to', 'of', 'for', 'from', 'in', 'on', 'with',
  'mission', 'missions', 'task', 'tasks', 'contract', 'contracts', 'generic', 'region',
  'phase', 'finale', 'event', 'intro', 'invite', 'rehire', 'repeat', 'counter',
  'delivery', 'haul', 'cargo', 'transport', 'kill', 'eliminate', 'attack', 'defend',
  'destroy', 'escort', 'retrieve', 'recover', 'salvage', 'bounty', 'security',
  'ship', 'ships', 'vehicle', 'target', 'location', 'outpost', 'station',
  'multi', 'single', 'large', 'small', 'bulk', 'resource', 'gather', 'gathering',
  'fleet', 'week', 'head', 'hunter', 'hunters', 'citizens', 'prosperity', 'guild',
]);

function contextIdentifierTokens(value) {
  const tokens = new Set();
  const add = (raw) => {
    const lower = String(raw || '').normalize('NFKC').toLowerCase();
    const faction = MATCH_CONTEXT_ALIASES.get(lower);
    if (faction) tokens.add(faction);
    const difficulty = DIFFICULTY_ALIASES.get(lower);
    if (difficulty) tokens.add(difficulty);
    else if (lower.length >= 3) tokens.add(fallbackToken(lower));
  };

  for (const part of String(value || '').normalize('NFKC').split(/[^a-zA-Z0-9]+/).filter(Boolean)) {
    const camelParts = part.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/\s+/).filter(Boolean);
    if (camelParts.length > 1) {
      // Keep only explicit aliases as whole words (for example HeadHunters); otherwise
      // compare the real PascalCase components so one shared fragment cannot dominate.
      if (MATCH_CONTEXT_ALIASES.has(part.toLowerCase())) add(part);
      camelParts.forEach(add);
    } else add(part);
  }
  return tokens;
}

function contextRawIdentifierTokens(value) {
  const tokens = new Set();
  for (const part of String(value || '').normalize('NFKC').split(/[^a-zA-Z0-9]+/).filter(Boolean)) {
    const camelParts = part.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/\s+/).filter(Boolean);
    for (const token of camelParts.length > 1 ? camelParts : [part]) tokens.add(token.toLowerCase());
  }
  return tokens;
}

function contextIdentifierGroups(value) {
  const groups = [];
  for (const part of String(value || '').normalize('NFKC').split(/[^a-zA-Z0-9]+/).filter(Boolean)) {
    const camelParts = part.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/\s+/).filter(Boolean);
    if (camelParts.length < 2) continue;
    const tokens = new Set(camelParts.flatMap((item) => [...contextIdentifierTokens(item)])
      .filter((token) => token.length >= 4 && !isContextMetaToken(token)
        && !MATCH_CONTEXT_FACTIONS.has(token)));
    if (tokens.size > 1) groups.push(tokens);
  }
  return groups;
}

function taskContextFactions(roots) {
  for (const root of roots) {
    const parts = String(root || '').split(/[^a-zA-Z0-9]+/).filter(Boolean);
    for (const part of parts.slice(0, 4)) {
      const faction = MATCH_CONTEXT_ALIASES.get(part.toLowerCase());
      if (faction) return new Set([faction]);
    }
  }
  return new Set();
}

function apiContextFactions(record) {
  const factions = new Set();
  const prefix = String(record.debug_name || '').split(/[_\-.]/).filter(Boolean)[0] || '';
  for (const value of [prefix, record.mission_giver, record.faction?.name]) {
    const compact = String(value || '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');
    const faction = MATCH_CONTEXT_ALIASES.get(compact);
    if (faction) factions.add(faction);
    for (const token of contextIdentifierTokens(value)) {
      if (MATCH_CONTEXT_FACTIONS.has(token)) factions.add(token);
    }
  }
  return factions;
}

function isContextMetaToken(token) {
  return MATCH_CONTEXT_STOP_TOKENS.has(token) || MATCH_CONTEXT_DIFFICULTIES.has(token)
    || isSystemToken(token) || /\d/.test(token);
}

function contextSystems(values) {
  const known = new Set(['stanton', 'pyro', 'nyx', 'terra', 'sierra', 'magnus',
    'cathcart', 'bremen', 'odessa', 'ellis', 'aday', 'hadrian']);
  const systems = new Set();
  for (const value of values) {
    for (const token of contextIdentifierTokens(value)) {
      const system = [...known].find((name) => token === name || new RegExp(`^${name}\\d+[a-z]?$`).test(token));
      if (system) systems.add(system);
    }
  }
  return systems;
}

function contextRoute(value) {
  const compact = String(value || '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');
  const place = '(station|outpost|tradepost|planet|moon|city|spaceport)';
  const match = compact.match(new RegExp(`${place}(?:to|2)${place}`));
  return match ? `${match[1]}>${match[2]}` : '';
}

function isOneEditApart(left, right) {
  if (left === right || Math.abs(left.length - right.length) > 1) return false;
  let i = 0;
  let j = 0;
  let edits = 0;
  while (i < left.length && j < right.length) {
    if (left[i] === right[j]) { i++; j++; continue; }
    if (++edits > 1) return false;
    if (left.length > right.length) i++;
    else if (right.length > left.length) j++;
    else { i++; j++; }
  }
  return edits + Number(i < left.length || j < right.length) === 1;
}

function identifierTokens(value) {
  const source = String(value || '').normalize('NFKC');
  const tokens = new Set();
  const add = (token) => {
    const lower = token.toLowerCase();
    const alias = DIFFICULTY_ALIASES.get(lower);
    if (alias) tokens.add(alias);
    else if (lower.length >= 3 && !MATCH_STOP_WORDS.has(lower)) tokens.add(lower);
  };
  const parts = source.split(/[^a-zA-Z0-9]+/).filter(Boolean);
  for (const part of parts) {
    add(part);
    // “VeryHard / VeryEasy” 必须作为整体匹配，不能让 Hard 误配 VeryHard。
    if (/^(?:very|super)?(?:hard|easy|medium)$/i.test(part)) continue;
    const camelParts = part.replace(/([a-z0-9])([A-Z])/g, '$1 $2').split(/\s+/).filter(Boolean);
    for (const camelPart of camelParts) add(camelPart);
    // INI sometimes stores a compound in lowercase ("blackbox") while API
    // debug names expose the same word at camel-case boundaries ("BlackBox").
    // Add only adjacent camel-case compounds; do not split arbitrary lowercase
    // words with a dictionary, which would create weak and noisy anchors.
    for (let start = 0; start < camelParts.length; start++) {
      let compound = '';
      for (let end = start; end < Math.min(camelParts.length, start + 3); end++) {
        compound += camelParts[end];
        if (end > start) add(compound);
      }
    }
  }
  return tokens;
}

function taskIdentifierRoots(task) {
  const roots = new Set();
  const id = String(task.id || '').replace(/_\d+$/, '');
  if (id) roots.add(id);
  for (const key of [task.sourceKeys?.title, task.sourceKeys?.description,
    ...(Array.isArray(task.sourceKeys?.objectives) ? task.sourceKeys.objectives : [])]) {
    const classified = classifyKey(String(key || ''));
    const root = (classified?.base || '').replace(/_\d+$/, '');
    if (root) roots.add(root);
  }
  return [...roots].sort((a, b) => b.length - a.length);
}

function taskIdentifierTokens(root) {
  const tokens = identifierTokens(root);
  // Hockrow's INI namespace uses "space" as a packaging suffix; the Wiki
  // encodes these records as BlackBoxRecovery and omits that suffix.
  if (/^Hockrow_BlackBox_space(?:_|$)/i.test(String(root || ''))) tokens.delete('space');
  return tokens;
}

function iniVariableSignature(task) {
  const text = [task.description, ...(task.objectives || []).map((item) => item.text)].join('\n');
  return new Set([...text.matchAll(/~mission\(([^)]+)\)/gi)].map((match) => match[1].trim().toLowerCase()));
}

function apiVariableSignature(record) {
  return new Set([...String(record.description || '').matchAll(/\[([a-z0-9_]+(?:\|[a-z0-9_ ]+)?)\]/gi)]
    .map((match) => match[1].trim().toLowerCase()));
}

function apiTemplateVariableSignature(record) {
  const variables = new Set([...`${record.title || ''}\n${record.description || ''}`.matchAll(/\[([^\]]+)\]/g)]
    .map((match) => match[1].trim().toLowerCase()).filter(Boolean));
  const pairedSuffixes = new Map();
  for (const variable of variables) {
    const separator = variable.lastIndexOf('|');
    if (separator < 0) continue;
    const scope = variable.slice(0, separator);
    const field = variable.slice(separator + 1);
    const suffix = field.match(/^(.+?)(title|description)$/i);
    if (!suffix) continue;
    const stem = `${scope}|${suffix[1]}`;
    const pair = pairedSuffixes.get(stem) || { title: [], description: [] };
    pair[suffix[2].toLowerCase()].push(variable);
    pairedSuffixes.set(stem, pair);
  }

  // API uses separate dynamic title/description fields for some INI variables.
  // Collapse only a title+description pair so one-sided lookalike variables
  // (for example RaceType|Title) stay distinct.
  for (const [stem, pair] of pairedSuffixes) {
    if (!pair.title.length || !pair.description.length) continue;
    pair.title.forEach((variable) => variables.delete(variable));
    pair.description.forEach((variable) => variables.delete(variable));
    variables.add(stem);
  }
  return variables;
}

function apiTitleFieldRoots(record) {
  return new Set([...String(record.title || '').matchAll(/\[([^\]]+)\]/g)]
    .map((match) => match[1].trim().split('|'))
    .filter((parts) => parts.length === 2 && parts[0] && parts[1])
    .map(([, field]) => field.match(/^(.+?)title$/i)?.[1] || '')
    .filter((root) => root.length >= 5)
    .map((root) => root.toLowerCase().replace(/[^a-z0-9]/g, '')));
}

const FALLBACK_GENERIC_TOKENS = new Set([
  'address', 'construction', 'contractor', 'description', 'easy', 'hard', 'intro', 'item',
  'last', 'location', 'medium', 'mission', 'missions', 'name', 'pu', 'steal',
  'maintenance', 'task', 'tasks', 'title', 'veryhard', 'veryeasy',
]);

function fallbackToken(token) {
  const lower = String(token || '').toLowerCase();
  return lower.length >= 7 && lower.endsWith('s') ? lower.slice(0, -1) : lower;
}

function apiTemplateFieldTokens(variables) {
  const tokens = new Set();
  for (const variable of variables) {
    const field = variable.split('|').at(-1) || '';
    const suffixStem = field.match(/^(.+?)(?:title|description)$/i)?.[1];
    for (const value of [field, suffixStem].filter(Boolean)) {
      for (const token of identifierTokens(value)) tokens.add(fallbackToken(token));
    }
  }
  return tokens;
}

function signatureSimilarity(left, right) {
  if (!left.size || !right.size) return 0;
  let shared = 0;
  for (const item of left) if (right.has(item)) shared++;
  return (2 * shared) / (left.size + right.size);
}

const EXPLICIT_VARIANT_TOKENS = ['repeat', 'rehire', 'intro', 'invite', 'counter', 'ruto'];
const CONFIRMED_API_TASK_FAMILY_ALIASES = new Map([
  ['spacesteal', 'PU_Steal_PVE_Stanton_3_Easy'],
  ['mg_ruto_spacesteal', 'PU_Steal_PVE_Stanton_2_Ruto_Intro'],
]);

function taskFamilyRoot(task) {
  return String(task.id || '').replace(/_\d+$/, '').toLowerCase();
}

function isAllowedApiTaskFamily(task, item) {
  const requiredFamily = [...CONFIRMED_API_TASK_FAMILY_ALIASES]
    .find(([, debugName]) => debugName === item.record.debug_name)?.[0];
  return !requiredFamily || requiredFamily === taskFamilyRoot(task);
}

function hasVariantConflict(task, apiTokens, ignoredTokens = []) {
  const taskTokens = identifierTokens(task.id || '');
  const ignored = new Set(ignoredTokens);
  return EXPLICIT_VARIANT_TOKENS.some((token) => !ignored.has(token)
    && taskTokens.has(token) !== apiTokens.has(token));
}

function isSystemToken(token) {
  return /^(?:stanton|pyro|nyx|terra|sierra|magnus|cathcart|bremen|odessa|ellis|aday|hadrian|independent|region[a-z]?)(?:\d+)?$/i.test(token);
}

function apiFamilySignature(item) {
  return [...item.tokens].filter((token) => !isSystemToken(token)).sort().join('|');
}

function buildApiIndex(records) {
  return records.map((record) => {
    const tokens = identifierTokens(record.debug_name || '');
    const contextTokens = contextIdentifierTokens(record.debug_name || '');
    const contextRawTokens = contextRawIdentifierTokens(record.debug_name || '');
    const contextFactionTokens = apiContextFactions(record);
    const templateVariables = apiTemplateVariableSignature(record);
    return {
      record,
      tokens,
      contextTokens,
      contextRawTokens,
      contextFactionTokens,
      contextSystems: contextSystems([record.debug_name, ...(record.star_systems || [])]),
      contextRoute: contextRoute(record.debug_name),
      contextDifficulties: new Set([...contextTokens].filter((token) => MATCH_CONTEXT_DIFFICULTIES.has(token))),
      fallbackNameTokens: new Set([...tokens].map(fallbackToken)),
      templateFieldTokens: apiTemplateFieldTokens(templateVariables),
      titleFieldRoots: apiTitleFieldRoots(record),
      compactName: String(record.debug_name || '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, ''),
      variables: apiVariableSignature(record),
      templateVariables,
    };
  });
}

function matchApiRecord(task, apiIndex) {
  const roots = taskIdentifierRoots(task);
  const taskSignature = iniVariableSignature(task);
  const candidates = [];
  for (const item of apiIndex) {
    if (!isAllowedApiTaskFamily(task, item) || hasVariantConflict(task, item.tokens)) continue;
    let bestRoot = null;
    for (const root of roots) {
      const tokens = taskIdentifierTokens(root);
      if (!tokens.size || [...tokens].some((token) => !item.tokens.has(token))) continue;
      const compactRoot = root.toLowerCase().replace(/[^a-z0-9]/g, '');
      const exact = compactRoot.length >= 5 && item.compactName.includes(compactRoot);
      const confidence = (exact ? 2 : 0) + tokens.size;
      if (!bestRoot || confidence > bestRoot.confidence) bestRoot = { root, tokens, confidence, exact };
    }
    if (!bestRoot) continue;
    const similarity = signatureSimilarity(taskSignature, item.variables);
    candidates.push({ ...item, ...bestRoot, similarity });
  }
  if (!candidates.length) return null;
  candidates.sort((a, b) => b.confidence - a.confidence || b.similarity - a.similarity
    || String(a.record.debug_name).localeCompare(String(b.record.debug_name)));
  const top = candidates[0];
  const second = candidates[1];
  if (!second) return { ...top, method: top.exact ? 'exact-key' : 'normalized-key' };
  const clearSignatureLead = top.similarity >= 0.45 && top.similarity - second.similarity >= 0.2;
  const clearKeyLead = top.confidence > second.confidence;
  if (clearSignatureLead || clearKeyLead) {
    return { ...top, method: clearSignatureLead ? 'key-and-template' : 'normalized-key' };
  }

  const sameRank = candidates.filter((item) => item.confidence === top.confidence
    && Math.abs(item.similarity - top.similarity) < 0.001);
  const family = sameRank.filter((item) => apiFamilySignature(item) === apiFamilySignature(top));
  if (family.length > 1 && top.tokens.size >= 2) {
    return { ...top, variantRecords: family.map((item) => item.record), method: 'key-family-variants' };
  }
  return null;
}

function matchApiByIdentifierAndTemplateField(task, apiIndex, identifierFrequency) {
  const taskTokens = new Set(taskIdentifierRoots(task)
    .flatMap((root) => [...identifierTokens(root)]).map(fallbackToken));
  const candidates = [];
  for (const item of apiIndex) {
    if (!isAllowedApiTaskFamily(task, item) || hasVariantConflict(task, item.tokens)) continue;
    const nameMatches = [...taskTokens].filter((token) => token.length >= 6
      && !FALLBACK_GENERIC_TOKENS.has(token)
      && identifierFrequency.get(token) === 1
      && item.fallbackNameTokens.has(token));
    const fieldMatches = [...taskTokens].filter((token) => token.length >= 6
      && !FALLBACK_GENERIC_TOKENS.has(token)
      && item.templateFieldTokens.has(token));
    if (nameMatches.length && fieldMatches.length) {
      candidates.push({ item, nameToken: nameMatches[0], fieldToken: fieldMatches[0] });
    }
  }
  if (candidates.length !== 1) return null;
  const { item, nameToken, fieldToken } = candidates[0];
  return {
    ...item,
    root: `${nameToken} + ${fieldToken}`,
    confidence: 2,
    similarity: 1,
    method: 'identifier-template',
  };
}

function matchApiByConfirmedTaskFamily(task, apiIndex) {
  const family = taskFamilyRoot(task);
  const debugName = CONFIRMED_API_TASK_FAMILY_ALIASES.get(family);
  if (!debugName) return null;
  const item = apiIndex.find((candidate) => candidate.record.debug_name === debugName);
  if (!item || !isAllowedApiTaskFamily(task, item) || hasVariantConflict(task, item.tokens, ['intro'])) return null;
  return {
    ...item,
    root: family,
    confidence: 3,
    similarity: 1,
    method: 'confirmed-family',
  };
}

function shubinOrderSizeFromIni(title) {
  const value = String(title || '');
  if (value.includes('特殊采购订单')) return 'special';
  if (value.includes('超小采购订单')) return 'xs';
  if (value.includes('超大采购订单')) return 'xl';
  if (value.includes('小型采购订单')) return 'small';
  if (value.includes('中型采购订单')) return 'medium';
  if (value.includes('大型采购订单')) return 'large';
  if (value.includes('主要采购订单')) return 'major';
  return '';
}

function shubinOrderSizeFromApi(title) {
  const value = String(title || '').toLowerCase();
  if (/special purchase order/.test(value)) return 'special';
  if (/\bxs\b/.test(value)) return 'xs';
  if (/\bxl\b/.test(value)) return 'xl';
  if (/\bsmall\b/.test(value)) return 'small';
  if (/\bmed(?:\.|\b)/.test(value)) return 'medium';
  if (/\blrg(?:\.|\b)/.test(value)) return 'large';
  if (/\bmjr(?:\.|\b)/.test(value)) return 'major';
  return '';
}

function normalizedHaulRoute(route) {
  return String(route || '').toLowerCase()
    .replace(/multi\d*tosingle/g, 'multitosingle')
    .replace(/singletomulti\d*/g, 'singletomulti')
    .replace(/[^a-z0-9]/g, '');
}

function matchApiByTemplateFamily(task, apiIndex) {
  const id = String(task.id || '');

  if (/^WSTR_TimeTrial_/i.test(id)) {
    const mode = /_OpenTrack(?:_|$)/i.test(id)
      ? 'OpenTrack'
      : /_repeat(?:_|$)/i.test(id) ? 'TimeTrial' : '';
    if (!mode) return null;
    const modeTitle = mode === 'OpenTrack' ? /\bOpen Track\b/i : /\bTime Trial\b/i;
    const candidates = apiIndex.filter((item) =>
      /^WildstarRacing_Race\d+_/i.test(String(item.record.debug_name || ''))
      && String(item.record.debug_name || '').endsWith('_' + mode)
      && String(item.record.mission_giver || '').toLowerCase().replace(/[^a-z0-9]/g, '') === 'wildstarracing'
      && modeTitle.test(String(item.record.title || ''))
      && /\[RaceType\]/i.test(String(item.record.title || '')))
      .sort((a, b) => String(a.record.debug_name).localeCompare(String(b.record.debug_name)));
    if (candidates.length < 2) return null;
    return {
      ...candidates[0],
      root: 'wildstarracing:' + mode.toLowerCase(),
      confidence: 10,
      similarity: 1,
      variantRecords: candidates.map((item) => item.record),
      method: 'template-family',
    };
  }

  const haulMatch = id.match(/^(Covalex|LingFamily|RedWind)_HaulCargo_(AToB|MultiToSingle|SingleToMulti)(?:_(.*))?$/i);
  if (haulMatch) {
    const [, issuerKey, taskRoute, tail = ''] = haulMatch;
    if (tail && !/^(?:\d+|Intro|Rehire)$/i.test(tail)) return null;
    const issuerGivers = {
      covalex: 'covalexindependentcontractors',
      lingfamily: 'lingfamilyhauling',
      redwind: 'redwindlinehaul',
    };
    const expectedGiver = issuerGivers[issuerKey.toLowerCase()];
    const requestedVariant = /^intro$/i.test(tail) ? 'intro'
      : /^rehire$/i.test(tail) ? 'rehire' : '';
    const wantedRoute = normalizedHaulRoute(taskRoute);
    const candidates = apiIndex.filter((item) => {
      const record = item.record;
      const debugName = String(record.debug_name || '');
      if (!/^HaulCargo_/i.test(debugName)) return false;
      if (String(record.mission_giver || '').toLowerCase().replace(/[^a-z0-9]/g, '') !== expectedGiver) return false;
      if (record.released === false || record.work_in_progress || record.not_for_release) return false;
      const apiRoute = debugName.match(/(?:^|_)(AToB|Multi\d*ToSingle|SingleToMulti\d*)(?:_|$)/i)?.[1] || '';
      if (normalizedHaulRoute(apiRoute) !== wantedRoute) return false;
      const hasIntro = /(?:^|_)intro(?:_|$)/i.test(debugName);
      const hasRehire = /(?:^|_)rehire(?:_|$)/i.test(debugName);
      if (requestedVariant === 'intro') return hasIntro;
      if (requestedVariant === 'rehire') return hasRehire;
      return !hasIntro && !hasRehire;
    }).sort((a, b) => String(a.record.debug_name).localeCompare(String(b.record.debug_name)));
    if (!candidates.length) return null;
    return {
      ...candidates[0],
      root: 'haul:' + issuerKey.toLowerCase() + ':' + wantedRoute + (requestedVariant ? ':' + requestedVariant : ''),
      confidence: 10 + candidates.length,
      similarity: 1,
      variantRecords: candidates.map((item) => item.record),
      method: 'template-family',
    };
  }

  if (!/^Shubin_Industrial_ShipMining_/i.test(id)) return null;
  const orderSize = shubinOrderSizeFromIni(task.title);
  const difficulty = id.match(/(?:^|_)(VE|VH|E|M|H|S)(?:_|$)/i)?.[1]?.toUpperCase();
  const rankByDifficulty = { VE: 0, E: 1, M: 2, H: 3, VH: 4, S: 5 };
  const expectedRank = rankByDifficulty[difficulty];
  const requestedSystem = id.match(/(?:^|_)(Stanton|Pyro|Nyx)(?:_|$)/i)?.[1]?.toLowerCase() || '';
  if (!orderSize || expectedRank == null) return null;

  const candidates = apiIndex.filter((item) => {
    const record = item.record;
    if (!/^Shubin_RG_Discovery_ShipMining_/i.test(String(record.debug_name || ''))) return false;
    if (String(record.mission_giver || '').toLowerCase().replace(/[^a-z0-9]/g, '') !== 'shubininterstellar') return false;
    if (record.released === false || record.work_in_progress || record.not_for_release) return false;
    if (shubinOrderSizeFromApi(record.title) !== orderSize) return false;
    if (Number(record.rank_index) !== expectedRank) return false;
    if (requestedSystem) {
      const systems = (Array.isArray(record.star_systems) ? record.star_systems : [])
        .map((system) => String(system).toLowerCase());
      if (!systems.includes(requestedSystem)) return false;
    }
    return true;
  }).sort((a, b) => String(a.record.debug_name).localeCompare(String(b.record.debug_name)));
  if (!candidates.length) return null;
  return {
    ...candidates[0],
    root: 'shubin:shipmining:' + orderSize + ':' + expectedRank
      + (requestedSystem ? ':' + requestedSystem : ''),
    confidence: 10 + candidates.length,
    similarity: 1,
    variantRecords: candidates.map((item) => item.record),
    method: 'template-family',
  };
}

function matchApiByTitleFieldRoot(task, apiIndex) {
  const roots = taskIdentifierRoots(task).map((root) =>
    String(root).toLowerCase().replace(/[^a-z0-9]/g, ''));
  const candidates = [];
  for (const item of apiIndex) {
    if (!isAllowedApiTaskFamily(task, item) || hasVariantConflict(task, item.tokens, ['intro'])) continue;
    const matchedRoot = [...item.titleFieldRoots].find((fieldRoot) =>
      roots.some((root) => root.endsWith(fieldRoot)));
    if (matchedRoot) candidates.push({ item, matchedRoot });
  }
  if (candidates.length !== 1) return null;
  const { item, matchedRoot } = candidates[0];
  return {
    ...item,
    root: matchedRoot,
    confidence: 1,
    similarity: 1,
    method: 'title-field',
  };
}

function matchApiByUniqueTaskIdentifier(task, apiIndex, identifierFrequency) {
  const taskTokens = new Set(taskIdentifierRoots(task)
    .flatMap((root) => [...identifierTokens(root)]).map(fallbackToken));
  const anchors = [...taskTokens].filter((token) => token.length >= 10
    && !FALLBACK_GENERIC_TOKENS.has(token)
    && identifierFrequency.get(token) === 1);
  if (!anchors.length) return null;

  const candidates = new Map();
  for (const anchor of anchors) {
    for (const item of apiIndex) {
      if (item.fallbackNameTokens.has(anchor) && isAllowedApiTaskFamily(task, item)
        && !hasVariantConflict(task, item.tokens)) {
        candidates.set(item, anchor);
      }
    }
  }
  if (candidates.size !== 1) return null;
  const [item, anchor] = candidates.entries().next().value;
  return {
    ...item,
    root: anchor,
    confidence: 1,
    similarity: 1,
    method: 'unique-identifier',
  };
}

function matchApiByContextualIdentifier(task, apiIndex, contextFrequency) {
  const roots = taskIdentifierRoots(task);
  const taskTokens = new Set(roots.flatMap((root) => [...contextIdentifierTokens(root)]));
  const taskRawTokens = new Set(roots.flatMap((root) => [...contextRawIdentifierTokens(root)]));
  const taskAnchors = new Set([...taskTokens].filter((token) => token.length >= 4
    && !isContextMetaToken(token) && !MATCH_CONTEXT_FACTIONS.has(token)));
  if (!taskAnchors.size) return null;

  const taskFactions = taskContextFactions(roots);
  const taskSystems = contextSystems(roots);
  const taskDifficulties = new Set([...taskTokens].filter((token) => MATCH_CONTEXT_DIFFICULTIES.has(token)));
  const taskRoute = roots.map(contextRoute).find(Boolean) || '';
  const candidates = [];

  for (const item of apiIndex) {
    if (!isAllowedApiTaskFamily(task, item) || hasVariantConflict(task, item.tokens)) continue;
    if (taskFactions.size && item.contextFactionTokens.size
      && ![...taskFactions].some((token) => item.contextFactionTokens.has(token))) continue;
    if (taskSystems.size && item.contextSystems.size
      && ![...taskSystems].some((token) => item.contextSystems.has(token))) continue;
    if (taskDifficulties.size && item.contextDifficulties.size
      && ![...taskDifficulties].some((token) => item.contextDifficulties.has(token))) continue;
    if (taskRoute && item.contextRoute && taskRoute !== item.contextRoute) continue;

    const apiAnchors = new Set([...item.contextTokens].filter((token) => token.length >= 4
      && !isContextMetaToken(token) && !MATCH_CONTEXT_FACTIONS.has(token)));
    const exactAnchors = [...taskAnchors].filter((token) => apiAnchors.has(token)
      && (contextFrequency.get(token) || 0) <= 60);
    const typoAnchors = [];
    for (const rawToken of taskRawTokens) {
      const token = fallbackToken(rawToken);
      if (rawToken.length < 7 || /\d/.test(rawToken) || MATCH_CONTEXT_ALIASES.has(rawToken)
        || isContextMetaToken(token) || !taskAnchors.has(token) || apiAnchors.has(token)) continue;
      const near = [...item.contextRawTokens].filter((candidate) => candidate.length >= 7
        && !/\d/.test(candidate) && !MATCH_CONTEXT_ALIASES.has(candidate)
        && (contextFrequency.get(fallbackToken(candidate)) || 0) <= 60
        && isOneEditApart(rawToken, candidate));
      const normalizedNear = [...new Set(near.map(fallbackToken))];
      if (normalizedNear.length === 1) typoAnchors.push([token, normalizedNear[0]]);
    }
    const factionMatch = [...taskFactions].some((token) => item.contextFactionTokens.has(token));
    const systemMatch = [...taskSystems].some((token) => item.contextSystems.has(token));
    const difficultyMatch = [...taskDifficulties].some((token) => item.contextDifficulties.has(token));
    const evidenceCount = exactAnchors.length + typoAnchors.length;
    const hasContextPair = evidenceCount >= 2;
    const matchedAnchors = new Set([...exactAnchors, ...typoAnchors.map(([token]) => token)]);
    const partialCompound = roots.flatMap(contextIdentifierGroups).some((group) => {
      const anchors = [...group].filter((token) => taskAnchors.has(token));
      return anchors.length > 1 && anchors.some((token) => !matchedAnchors.has(token));
    });
    if (partialCompound) continue;

    const hasFactionAndAnchor = exactAnchors.length >= 1 && factionMatch
      && (!taskDifficulties.size || difficultyMatch)
      && (!taskSystems.size || systemMatch || !item.contextSystems.size);
    if (!hasContextPair && !hasFactionAndAnchor) continue;

    const score = exactAnchors.length * 3 + typoAnchors.length * 2
      + Number(factionMatch) * 2 + Number(systemMatch) + Number(difficultyMatch)
      + Number(Boolean(taskRoute && item.contextRoute === taskRoute));
    candidates.push({ item, score, exactAnchors, typoAnchors });
  }

  if (!candidates.length) return null;
  candidates.sort((a, b) => b.score - a.score
    || String(a.item.record.debug_name).localeCompare(String(b.item.record.debug_name)));
  const top = candidates[0];
  if (candidates[1]?.score === top.score) return null;
  return {
    ...top.item,
    root: [...top.exactAnchors, ...top.typoAnchors.map(([left]) => left)].join(' + '),
    confidence: top.score,
    similarity: 1,
    method: top.typoAnchors.length ? 'identifier-typo' : 'contextual-identifier',
  };
}

function apiField(record, variantRecords = [record]) {
  if (!record) return null;
  const list = (value) => (Array.isArray(value) ? value.map((item) =>
    typeof item === 'string' ? item : item?.name || item?.title || '').filter(Boolean) : []);
  const numberOrNull = (value) => {
    if (value == null || value === '') return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  };
  const records = variantRecords?.length ? variantRecords : [record];
  const rewardMins = records.map((item) => numberOrNull(item.reward_min)).filter((value) => value > 0);
  const rewardMaxes = records.map((item) => numberOrNull(item.reward_max)).filter((value) => value > 0);
  const rewardMin = rewardMins.length ? Math.min(...rewardMins) : null;
  const rewardMax = rewardMaxes.length ? Math.max(...rewardMaxes) : null;
  const starSystems = [...new Set(records.flatMap((item) => list(item.star_systems)))];
  const blueprintRewards = [...new Set(records.flatMap((item) => [
    ...list(item.blueprints), ...list(item.blueprint_rewards),
  ]))];
  const rewardEntries = records.flatMap((item) => [
    item.rewards,
    item.other_rewards,
    item.additional_rewards,
  ].flatMap((value) => Array.isArray(value) ? value : value == null ? [] : [value]));
  const otherRewards = [...new Set(rewardEntries.map((item) => {
    if (typeof item === 'string') return item.trim();
    const name = item?.name || item?.title || item?.label || item?.description || '';
    if (!name) return '';
    const amount = numberOrNull(item?.amount ?? item?.quantity ?? item?.count);
    return amount ? `${name} × ${amount}` : name;
  }).filter(Boolean))];
  const reputationRewards = [...new Set(records.flatMap((item) => Array.isArray(item.reputation_gained)
    ? item.reputation_gained.map((reward) => {
      const parts = [];
      if (reward?.faction) parts.push(reward.faction);
      if (numberOrNull(reward?.amount) != null) parts.push(`+${reward.amount} 声望`);
      if (reward?.tier && reward.tier !== 'Undefined Name') parts.push(reward.tier);
      return parts.join(' · ');
    }).filter(Boolean)
    : []))];
  const variants = records.map((item) => ({
    debugName: item.debug_name || '',
    title: item.title || '',
    starSystems: list(item.star_systems),
    rewardMin: numberOrNull(item.reward_min),
    rewardMax: numberOrNull(item.reward_max),
    url: item.web_url || item.link || '',
  }));
  return {
    uuid: record.uuid || '',
    title: record.title || '',
    debugName: record.debug_name || '',
    missionGiver: record.mission_giver || '',
    faction: record.faction?.name || '',
    starSystems,
    rewardMin,
    rewardMax,
    blueprintRewards,
    otherRewards,
    reputationRewards,
    variantCount: Math.max(records.length, ...records.map((item) => Number(item.variant_count) || 0)),
    variants,
    rewardCurrency: record.reward_currency || 'UEC',
    rewardScope: record.reward_scope || '',
    rank: numberOrNull(record.rank_index),
    maxPlayers: numberOrNull(record.max_players_per_instance),
    timeMinutes: numberOrNull(record.time_to_complete_minutes),
    legality: record.legality_label || '',
    illegal: Boolean(record.illegal),
    shareable: typeof record.shareable === 'boolean' ? record.shareable : null,
    onceOnly: typeof record.once_only === 'boolean' ? record.once_only : null,
    hasCombat: typeof record.has_combat === 'boolean' ? record.has_combat : null,
    hasPrerequisites: typeof record.has_prerequisites === 'boolean' ? record.has_prerequisites : null,
    released: typeof record.released === 'boolean' ? record.released : null,
    version: record.version || record.game_version || '',
    url: record.web_url || record.link || '',
  };
}

function fuseTasks(tasks, apiData) {
  const apiIndex = buildApiIndex(apiData.records);
  const identifierFrequency = new Map();
  const contextFrequency = new Map();
  for (const item of apiIndex) {
    for (const token of item.fallbackNameTokens) {
      identifierFrequency.set(token, (identifierFrequency.get(token) || 0) + 1);
    }
    for (const token of item.contextTokens) {
      contextFrequency.set(token, (contextFrequency.get(token) || 0) + 1);
    }
  }

  const primaryMatches = tasks.map((task) => matchApiRecord(task, apiIndex));
  const fallbackMatches = tasks.map((task, index) => {
    if (primaryMatches[index]) return null;
    return matchApiByConfirmedTaskFamily(task, apiIndex)
      || matchApiByTemplateFamily(task, apiIndex)
      || matchApiByIdentifierAndTemplateField(task, apiIndex, identifierFrequency)
      || matchApiByTitleFieldRoot(task, apiIndex)
      || matchApiByUniqueTaskIdentifier(task, apiIndex, identifierFrequency)
      || matchApiByContextualIdentifier(task, apiIndex, contextFrequency);
  });
  const apiFamilies = new Map();
  const recordTaskFamily = (match, index) => {
    if (!match) return;
    const apiKey = match.record.uuid || match.record.debug_name;
    const family = taskFamilyRoot(tasks[index]);
    const families = apiFamilies.get(apiKey) || { strong: new Set(), unique: new Set() };
    const target = match.method === 'unique-identifier' ? families.unique : families.strong;
    target.add(family);
    apiFamilies.set(apiKey, families);
  };
  primaryMatches.forEach(recordTaskFamily);
  const isContextualMatch = (match) => match?.method === 'contextual-identifier'
    || match?.method === 'identifier-typo';
  const contextualFamilies = new Map();
  fallbackMatches.forEach((match, index) => {
    if (!isContextualMatch(match)) {
      recordTaskFamily(match, index);
      return;
    }
    const apiKey = match.record.uuid || match.record.debug_name;
    const families = contextualFamilies.get(apiKey) || new Set();
    families.add(taskFamilyRoot(tasks[index]));
    contextualFamilies.set(apiKey, families);
  });

  const methods = {};
  let matched = 0;
  for (const [index, task] of tasks.entries()) {
    const primaryMatch = primaryMatches[index];
    const fallbackMatch = fallbackMatches[index];
    const fallbackKey = fallbackMatch && (fallbackMatch.record.uuid || fallbackMatch.record.debug_name);
    const families = apiFamilies.get(fallbackKey);
    const family = taskFamilyRoot(task);
    const fallbackIsUnique = fallbackMatch?.method === 'unique-identifier';
    const contextSet = contextualFamilies.get(fallbackKey);
    const familyConfirmed = fallbackMatch?.method === 'template-family'
      ? true
      : isContextualMatch(fallbackMatch)
      ? contextSet?.size === 1 && contextSet.has(family)
        && [...(families?.strong || [])].every((candidate) => candidate === family)
        && [...(families?.unique || [])].every((candidate) => candidate === family)
      : fallbackIsUnique
        ? families?.strong.size === 0
          ? families?.unique.size === 1 && families.unique.has(family)
          : families?.strong.size === 1 && families.strong.has(family)
            && families.unique.size === 1 && families.unique.has(family)
        : families?.strong.size === 1 && families.strong.has(family);
    const match = primaryMatch || (familyConfirmed ? fallbackMatch : null);
    if (!match) continue;
    task.api = apiField(match.record, match.variantRecords);
    task.apiMatch = {
      method: match.method,
      key: match.root,
      confidence: match.confidence,
      templateSimilarity: Number(match.similarity.toFixed(2)),
      variantRecords: match.variantRecords?.length || 1,
    };
    methods[match.method] = (methods[match.method] || 0) + 1;
    matched++;
  }
  return { matched, unmatched: tasks.length - matched, methods };
}

async function main() {
  await mkdir(dirname(CATALOG_PATH), { recursive: true });
  const sourceState = await syncIniSource();
  const sourceText = await readFile(SOURCE_PATH, 'utf8');
  const entries = parseIni(sourceText);
  const tasks = extractTasks(entries);
  if (!tasks.length) throw new Error('没有从 INI 中解析到任务词条，拒绝生成空目录。');
  const apiData = await fetchMissionApi();
  const matchStats = fuseTasks(tasks, apiData);

  const categoryCounts = {};
  tasks.forEach((task) => { categoryCounts[task.category] = (categoryCounts[task.category] || 0) + 1; });
  const catalog = {
    schemaVersion: 3,
    source: {
      name: 'Star Citizen ToolBox 简体中文 global.ini',
      url: INI_URL,
      sha256: sourceState.sha256 || sha(sourceText),
      syncedAt: sourceState.syncedAt || '',
    },
    apiSource: {
      name: 'Star Citizen Wiki API',
      url: API_URL,
      version: apiData.version || '',
      fetchedAt: apiData.fetchedAt || '',
      stale: Boolean(apiData.stale),
      total: apiData.total || apiData.records.length,
      matched: matchStats.matched,
      unmatched: matchStats.unmatched,
      matchMethods: matchStats.methods,
    },
    total: tasks.length,
    categories: categoryCounts,
    tasks,
  };
  const changed = await writeCatalogIfChanged(CATALOG_PATH, catalog);
  console.log(JSON.stringify({
    iniEntries: entries.size,
    taskCount: tasks.length,
    apiRecords: apiData.records.length,
    apiVersion: apiData.version,
    apiMatched: matchStats.matched,
    apiUnmatched: matchStats.unmatched,
    matchMethods: matchStats.methods,
    apiStale: Boolean(apiData.stale),
    categoryCounts,
    outputBytes: Buffer.byteLength(JSON.stringify(catalog)),
    catalogChanged: changed,
  }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
