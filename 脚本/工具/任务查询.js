const PAGE_SIZE = 30;
const UPSTREAM_PAGE_SIZE = 30;
const SUPPORTED_SNAPSHOT_PAGE_SIZES = new Set([30, 200]);
const NO_DATA = '无';
const SNAPSHOT_MANIFEST_TTL = 5 * 60 * 1000;
const SEARCH_PAGE_CONCURRENCY = 4;
const LOCAL_PREVIEW = ['localhost', '127.0.0.1'].includes(location.hostname);
const SNAPSHOT_BASE_URL = LOCAL_PREVIEW
  ? `${location.origin}/api/preview/missions/v1`
  : 'https://data.995911.xyz/missions/v1';
const SNAPSHOT_SOURCE_LABEL = LOCAL_PREVIEW ? '本地预览服务' : 'Cloudflare R2/CDN';
const TERM_INDEX_URL = '/脚本/数据/任务翻译词库.json';
const RUN_STYLE_ID = 'mission-tool-styles';
let glossaryPromise;
let missionSnapshotCache = null;
let runSequence = 0;
let activeLifecycle;
const activeTranslators = new Set();
const translationCache = new Map();

const MISSION_STYLES = `
  .mission-modal { width: min(96vw, 1280px) !important; max-width: 1280px !important; max-height: 91vh !important; padding: 22px !important; }
  .mission-tool { color: #d7e7ed; font-family: inherit; }
  .mission-intro { margin: 0 0 14px; color: #a9c5d0; font-size: 14px; line-height: 1.65; }
  .mission-search { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 9px; margin: 14px 0 10px; }
  .mission-search input { box-sizing: border-box; width: 100%; min-height: 46px; padding: 10px 14px; border: 1px solid rgba(113, 194, 221, .32); border-radius: 9px; outline: 0; color: #eef8fb; background: rgba(5, 19, 31, .78); font: inherit; font-size: 16px; }
  .mission-search input:focus { border-color: #55c7e3; box-shadow: 0 0 0 3px rgba(85, 199, 227, .12); }
  .mission-action, .mission-page-button, .mission-original-button { border: 1px solid rgba(96, 190, 218, .35); border-radius: 8px; color: #bdeaf4; background: rgba(30, 91, 116, .34); font: inherit; font-weight: 650; cursor: pointer; }
  .mission-action { min-height: 44px; padding: 0 16px; font-size: 14px; }
  .mission-action:hover, .mission-page-button:hover:not(:disabled), .mission-original-button:hover:not(:disabled) { border-color: #55c7e3; background: rgba(42, 132, 160, .38); }
  .mission-action.secondary { color: #afc3cc; background: rgba(255,255,255,.035); }
  .mission-hint { margin: 0 0 13px; color: #819eaa; font-size: 12px; line-height: 1.6; }
  .mission-status { min-height: 27px; margin: 0 0 12px; color: #9ec8d5; font-size: 13px; line-height: 1.6; }
  .mission-status.error { color: #ff8e91; }
  .mission-status.warn { color: #ffd08d; }
  .mission-results { display: grid; gap: 14px; }
  .mission-empty { padding: 34px 16px; border: 1px dashed rgba(115, 184, 205, .24); border-radius: 12px; color: #9bb5bf; text-align: center; }
  .mission-card { overflow: hidden; border: 1px solid rgba(105, 183, 208, .22); border-radius: 14px; background: linear-gradient(150deg, rgba(23, 46, 65, .96), rgba(9, 23, 37, .96)); box-shadow: 0 8px 24px rgba(0, 0, 0, .16); }
  .mission-card-head { display: grid; grid-template-columns: 42px minmax(0,1fr) auto; align-items: center; gap: 12px; padding: 16px 19px; border-bottom: 1px solid rgba(119, 190, 211, .15); background: rgba(3, 17, 29, .28); }
  .mission-mark { display: grid; width: 42px; height: 42px; place-items: center; border: 1px solid rgba(73, 212, 233, .34); border-radius: 12px; color: #57d7ec; background: rgba(30, 151, 174, .11); font-size: 21px; }
  .mission-kicker { margin-bottom: 3px; color: #92cbd8; font-size: 12px; font-weight: 650; letter-spacing: .04em; }
  .mission-title { margin: 0; color: #f2f8fa; font-size: 20px; line-height: 1.35; overflow-wrap: anywhere; }
  .mission-title-source { margin-top: 3px; color: #97aeb8; font-size: 13px; line-height: 1.45; overflow-wrap: anywhere; }
  .mission-version { align-self: start; padding: 5px 8px; border: 1px solid rgba(125, 165, 183, .2); border-radius: 7px; color: #a8c5cf; font-size: 11px; white-space: nowrap; }
  .mission-card-body { padding: 15px 19px 18px; }
  .mission-tags { display: flex; flex-wrap: wrap; gap: 7px; margin-bottom: 12px; }
  .mission-tag { display: inline-flex; align-items: center; min-height: 25px; padding: 3px 9px; border: 1px solid rgba(106, 183, 204, .23); border-radius: 999px; color: #b8d4dc; background: rgba(27, 108, 130, .12); font-size: 12px; }
  .mission-tag.good { border-color: rgba(91, 202, 146, .28); color: #9ce0ba; background: rgba(40, 138, 87, .12); }
  .mission-tag.warn { border-color: rgba(246, 144, 102, .35); color: #ffc19f; background: rgba(162, 75, 43, .13); }
  .mission-summary { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 8px; margin-bottom: 11px; }
  .mission-summary-item, .mission-fact, .mission-rep, .mission-standing { min-width: 0; padding: 9px 11px; border: 1px solid rgba(123, 166, 185, .11); border-radius: 9px; background: rgba(4, 15, 24, .30); }
  .mission-label { display: block; margin-bottom: 3px; color: #92aeb9; font-size: 11px; }
  .mission-value { display: block; color: #edf7fa; font-size: 14px; font-weight: 700; line-height: 1.45; overflow-wrap: anywhere; }
  .mission-details { margin-top: 12px; border: 1px solid rgba(105, 183, 208, .18); border-radius: 10px; background: rgba(3, 14, 24, .25); }
  .mission-details > summary { padding: 11px 13px; color: #9fe1ed; font-size: 14px; font-weight: 700; cursor: pointer; }
  .mission-details[open] > summary { border-bottom: 1px solid rgba(105, 183, 208, .15); }
  .mission-details-inner { padding: 14px; }
  .mission-section { margin: 0 0 15px; }
  .mission-section:last-child { margin-bottom: 0; }
  .mission-section-heading { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 0 8px; color: #eff8fb; font-size: 16px; }
  .mission-section-heading::before { content: ''; width: 3px; height: 16px; margin-right: -4px; border-radius: 4px; background: #4dd1e8; }
  .mission-section-heading span { margin-right: auto; }
  .mission-description { min-height: 36px; padding: 12px 13px; border: 1px solid rgba(109, 171, 193, .14); border-radius: 9px; color: #d5e3e8; background: rgba(3, 13, 21, .35); font-size: 14px; line-height: 1.7; white-space: pre-wrap; overflow-wrap: anywhere; }
  .mission-original-button { flex: 0 0 auto; padding: 6px 10px; font-size: 12px; }
  .mission-original-button:disabled { opacity: .5; cursor: default; }
  .mission-facts, .mission-reps { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 6px; }
  .mission-fact { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
  .mission-fact .mission-label { flex: 0 0 auto; margin: 0; font-size: 12px; }
  .mission-fact .mission-value { text-align: right; font-size: 13px; }
  .mission-rep { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; color: #abc1ca; font-size: 13px; }
  .mission-rep strong { color: #edf7fa; white-space: nowrap; }
  .mission-standings { display: grid; grid-template-columns: repeat(4,minmax(0,1fr)); gap: 6px; }
  .mission-standing-name { display: block; margin-bottom: 3px; color: #a9c0c9; font-size: 12px; line-height: 1.4; overflow-wrap: anywhere; }
  .mission-standing-value { display: block; color: #edf7fa; font-size: 13px; font-weight: 700; }
  .mission-data-note { margin: 8px 0 0; color: #ffd08d; font-size: 12px; line-height: 1.6; }
  .mission-card-foot { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 8px 16px; padding: 11px 19px; border-top: 1px solid rgba(105, 183, 208, .15); color: #839da7; font-size: 11px; }
  .mission-card-foot a, .mission-credit a { color: #69d8e9; text-decoration: none; }
  .mission-card-foot a:hover, .mission-credit a:hover { text-decoration: underline; }
  .mission-pages { display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 7px; margin: 15px 0 4px; }
  .mission-page-button { min-height: 36px; padding: 6px 11px; font-size: 13px; }
  .mission-page-button:disabled { opacity: .38; cursor: default; }
  .mission-page-indicator { padding: 0 5px; color: #c5dbe2; font-size: 13px; }
  .mission-credit { margin: 14px 0 0; color: #819ba6; font-size: 11px; line-height: 1.6; }
  @media (max-width: 760px) {
    .mission-modal { width: 96vw !important; max-height: 94vh !important; padding: 14px !important; }
    .mission-search { grid-template-columns: minmax(0,1fr) auto; }
    .mission-search .mission-action.secondary { grid-column: 1 / -1; }
    .mission-summary { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .mission-standings { grid-template-columns: repeat(2,minmax(0,1fr)); }
    .mission-card-head { grid-template-columns: 36px minmax(0,1fr); gap: 10px; padding: 13px; }
    .mission-mark { width: 36px; height: 36px; }
    .mission-version { grid-column: 2; justify-self: start; margin-top: -3px; }
    .mission-card-body { padding: 12px 13px 15px; }
    .mission-details-inner { padding: 11px; }
  }
  @media (max-width: 480px) {
    .mission-facts, .mission-reps { grid-template-columns: minmax(0,1fr); }
    .mission-fact { align-items: flex-start; flex-direction: column; gap: 4px; }
    .mission-fact .mission-value { text-align: left; }
    .mission-section-heading { align-items: flex-start; flex-wrap: wrap; }
  }
`;

function ensureStyles() {
  if (document.getElementById(RUN_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = RUN_STYLE_ID;
  style.textContent = MISSION_STYLES;
  document.head.append(style);
}

function node(tag, className = '', text = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined && text !== null) element.textContent = String(text);
  return element;
}

function asText(value, fallback = '') {
  if (value === null || value === undefined || value === '') return fallback;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map((item) => asText(item)).filter(Boolean).join('、');
  return asText(value.display_name || value.name || value.title || value.label || value.value, fallback);
}

function booleanText(value) {
  if (value === true) return '是';
  if (value === false) return '否';
  return NO_DATA;
}

function formatNumber(value) {
  return Number.isFinite(value) ? new Intl.NumberFormat('zh-CN').format(value) : '';
}

function rewardText(mission) {
  const low = Number(mission.reward_min);
  const high = Number(mission.reward_max);
  const rawCurrency = asText(mission.reward_currency, NO_DATA);
  const currency = /^auec$/i.test(rawCurrency) ? 'aUEC' : /^uec$/i.test(rawCurrency) ? 'UEC' : rawCurrency;
  const hasLow = Number.isFinite(low) && low > 0;
  const hasHigh = Number.isFinite(high) && high > 0;
  const amount = hasLow && hasHigh && low !== high
    ? `${formatNumber(low)}–${formatNumber(high)}`
    : hasLow ? formatNumber(low) : hasHigh ? formatNumber(high) : '';
  const value = node('strong', 'mission-value mission-no-translate');
  value.setAttribute('translate', 'no');
  value.lang = 'en';
  if (!amount) {
    value.textContent = NO_DATA;
    value.removeAttribute('translate');
    value.removeAttribute('lang');
    value.classList.remove('mission-no-translate');
    return value;
  }
  value.append(document.createTextNode(`${amount} `));
  const currencyLabel = node('span', 'mission-currency', currency);
  currencyLabel.setAttribute('translate', 'no');
  currencyLabel.lang = 'en';
  value.append(currencyLabel);
  return value;
}

function getDescription(mission) {
  if (typeof mission.description_html === 'string' && mission.description_html.trim()) {
    const parsed = new DOMParser().parseFromString(mission.description_html, 'text/html');
    parsed.querySelectorAll('script, style, iframe, object').forEach((element) => element.remove());
    const blockTags = new Set(['ADDRESS', 'ARTICLE', 'BLOCKQUOTE', 'DIV', 'H1', 'H2', 'H3', 'H4', 'LI', 'OL', 'P', 'SECTION', 'UL']);
    const pieces = [];
    const walk = (element) => {
      for (const child of element.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          pieces.push(child.nodeValue || '');
        } else if (child.nodeType === Node.ELEMENT_NODE) {
          if (child.tagName === 'BR' || child.tagName === 'HR') {
            pieces.push('\n');
          } else {
            walk(child);
            if (blockTags.has(child.tagName)) pieces.push('\n\n');
          }
        }
      }
    };
    walk(parsed.body);
    return pieces.join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim() || NO_DATA;
  }
  if (typeof mission.description === 'string' && mission.description.trim()) return mission.description.trim();
  return NO_DATA;
}

function getNames(values) {
  if (!Array.isArray(values)) return [];
  return values.map((value) => asText(value)).filter(Boolean);
}

function collectTermPairs(rows, version = '') {
  const englishTargets = new Map();
  const chineseTargets = new Map();
  const protectedChineseTerms = new Set();
  const add = (map, source, target) => {
    const text = String(source || '').trim();
    const translation = String(target || '').trim();
    if (!text || !translation || text === translation) return;
    const key = text.toLocaleLowerCase('en-US');
    if (!map.has(key)) map.set(key, { source: text, targets: new Set() });
    map.get(key).targets.add(translation);
  };

  for (const row of rows) {
    if (!Array.isArray(row) || row.length < 2) continue;
    const [english, chinese, aliases] = row;
    add(englishTargets, english, chinese);
    add(chineseTargets, chinese, english);
    if (typeof chinese === 'string' && /[\u3400-\u9fff]/.test(chinese)) protectedChineseTerms.add(chinese.trim());
    if (Array.isArray(aliases)) {
      for (const alias of aliases) {
        add(englishTargets, alias, chinese);
        add(chineseTargets, alias, english);
      }
    }
  }

  const unique = (map) => [...map.values()]
    .filter((entry) => entry.targets.size === 1)
    .map((entry) => [entry.source, [...entry.targets][0]]);
  return {
    english: makeTrie(unique(englishTargets)),
    chinese: makeTrie(unique(chineseTargets)),
    protectedChinese: makeTrie([...protectedChineseTerms].map((term) => [term, term])),
    version,
  };
}

function makeTrie(entries) {
  const root = Object.create(null);
  for (const [source, target] of entries) {
    const normalized = source.toLocaleLowerCase('en-US');
    let cursor = root;
    for (const character of normalized) {
      cursor.next ||= Object.create(null);
      cursor.next[character] ||= Object.create(null);
      cursor = cursor.next[character];
    }
    cursor.target = target;
    cursor.source = source;
  }
  return root;
}

function loadTermIndexes() {
  if (!glossaryPromise) {
    glossaryPromise = fetch(TERM_INDEX_URL, { cache: 'force-cache' })
      .then((response) => {
        if (!response.ok) throw new Error('术语表暂时无法载入');
        return response.json();
      })
      .then((data) => collectTermPairs(data.terms || [], data.sourceSha256 || ''))
      .catch((error) => {
        glossaryPromise = null;
        throw error;
      });
  }
  return glossaryPromise;
}

function isAsciiWord(character) {
  return Boolean(character && /[A-Za-z0-9]/.test(character));
}

function matchTerm(text, start, trie, asciiBoundary) {
  if (!trie) return null;
  let cursor = trie;
  let best = null;
  for (let end = start; end < text.length; end += 1) {
    const character = text[end].toLocaleLowerCase('en-US');
    cursor = cursor.next?.[character];
    if (!cursor) break;
    if (!cursor.target) continue;
    const before = text[start - 1];
    const after = text[end + 1];
    const startsWord = isAsciiWord(cursor.source[0]);
    const endsWord = isAsciiWord(cursor.source.at(-1));
    if (asciiBoundary && ((startsWord && isAsciiWord(before)) || (endsWord && isAsciiWord(after)))) continue;
    best = { end: end + 1, target: cursor.target };
  }
  return best;
}

function protectKnownTerms(root, indexes) {
  if (!root || !indexes) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const textNodes = [];
  while (walker.nextNode()) {
    const textNode = walker.currentNode;
    if (textNode.nodeValue && !textNode.parentElement?.closest('[translate="no"]')) textNodes.push(textNode);
  }

  for (const textNode of textNodes) {
    const text = textNode.nodeValue;
    const fragment = document.createDocumentFragment();
    let cursor = 0;
    let plainStart = 0;
    let found = false;
    while (cursor < text.length) {
      const english = matchTerm(text, cursor, indexes.english, true);
      const chinese = matchTerm(text, cursor, indexes.protectedChinese, false);
      const match = !english ? chinese : (!chinese || english.end >= chinese.end ? english : chinese);
      if (!match) {
        cursor += 1;
        continue;
      }
      found = true;
      if (cursor > plainStart) fragment.append(document.createTextNode(text.slice(plainStart, cursor)));
      const protectedTerm = document.createElement('span');
      protectedTerm.setAttribute('translate', 'no');
      protectedTerm.textContent = text.slice(cursor, match.end);
      fragment.append(protectedTerm);
      cursor = match.end;
      plainStart = cursor;
    }
    if (!found) continue;
    if (plainStart < text.length) fragment.append(document.createTextNode(text.slice(plainStart)));
    textNode.replaceWith(fragment);
  }
}

function protectText(text, trie, asciiBoundary) {
  const saved = [];
  const markers = new Map();
  const save = (value) => {
    const marker = `\uE000${saved.length.toString(36)}\uE001`;
    saved.push(value);
    markers.set(marker, value);
    return marker;
  };

  const withPlaceholders = String(text || '').replace(/\[[^\]\r\n]{1,90}\]/g, save);
  let output = '';
  for (let index = 0; index < withPlaceholders.length;) {
    if (withPlaceholders[index] === '\uE000') {
      const markerEnd = withPlaceholders.indexOf('\uE001', index + 1);
      if (markerEnd !== -1) {
        output += withPlaceholders.slice(index, markerEnd + 1);
        index = markerEnd + 1;
        continue;
      }
    }
    const match = matchTerm(withPlaceholders, index, trie, asciiBoundary);
    if (match) {
      output += save(match.target);
      index = match.end;
    } else {
      output += withPlaceholders[index];
      index += 1;
    }
  }

  return {
    text: output,
    restore(value) {
      return String(value || '').replace(/\uE000([0-9a-z]+)\uE001/g, (marker, key) => {
        const index = Number.parseInt(key, 36);
        return saved[index] ?? markers.get(marker) ?? marker;
      });
    },
  };
}

function createLocalTranslator(sourceLanguage, targetLanguage, onProgress = () => {}) {
  if (!('Translator' in window) || typeof window.Translator.create !== 'function') return Promise.resolve(null);
  try {
    onProgress('正在准备浏览器本机翻译模型…');
    return Promise.resolve(window.Translator.create({
      sourceLanguage,
      targetLanguage,
      monitor(monitor) {
        monitor.addEventListener('downloadprogress', (event) => {
          const percent = Math.max(0, Math.min(100, Math.round(event.loaded * 100)));
          onProgress(`正在准备浏览器本机翻译模型 ${percent}%…`);
        });
      },
    })).catch(() => null);
  } catch (error) {
    return Promise.resolve(null);
  }
}

async function translateProtected(text, translator, trie, sourceIsEnglish = true) {
  if (!translator || !text) return text;
  const languageDirection = sourceIsEnglish ? 'en-zh' : 'zh-en';
  const key = `${languageDirection}|${text}`;
  if (translationCache.has(key)) return translationCache.get(key);
  const prepared = protectText(text, trie, sourceIsEnglish);
  const translated = await translator.translate(prepared.text);
  const restored = prepared.restore(translated).trim() || text;
  translationCache.set(key, restored);
  if (translationCache.size > 500) translationCache.delete(translationCache.keys().next().value);
  return restored;
}

function exactGlossaryTerm(value, trie) {
  const text = asText(value);
  if (!text) return text;
  const match = matchTerm(text, 0, trie, false);
  return match && match.end === text.length ? match.target : text;
}

function appendFact(grid, label, value) {
  const item = node('div', 'mission-fact');
  const displayValue = value === null || value === undefined || value === '' ? NO_DATA : value;
  item.append(node('span', 'mission-label', label), node('strong', 'mission-value', displayValue));
  grid.append(item);
}

function section(title, content) {
  const wrapper = node('section', 'mission-section');
  const heading = node('h4', 'mission-section-heading');
  heading.append(node('span', '', title));
  wrapper.append(heading, content);
  return wrapper;
}

function factGrid(entries) {
  const grid = node('div', 'mission-facts');
  for (const [label, value] of entries) appendFact(grid, label, value);
  return grid;
}

function formatStanding(value) {
  if (!value || typeof value !== 'object') return NO_DATA;
  const name = asText(value.name, NO_DATA);
  const points = Number.isFinite(value.min_reputation) ? formatNumber(value.min_reputation) : NO_DATA;
  return `${name}（${points}）`;
}

function cooldownFacts(cooldown) {
  const value = cooldown && typeof cooldown === 'object' ? cooldown : {};
  return [
    ['冷却说明', asText(value.label, NO_DATA)],
    ['正常接取后个人冷却', Number.isFinite(value.personal_seconds) ? `${value.personal_seconds} 秒` : NO_DATA],
    ['放弃任务后冷却', Number.isFinite(value.abandoned_seconds) ? `${value.abandoned_seconds} 秒` : NO_DATA],
  ];
}

function getLocations(mission) {
  const names = [
    ...getNames(mission.star_systems),
    ...getNames(mission.starmap_locations),
    ...getNames(mission.merged_locations),
  ];
  return [...new Set(names)];
}

function hasLegalityConflict(mission) {
  const label = asText(mission.legality_label).toLowerCase();
  return (label.includes('illegal') && mission.illegal === false)
    || ((label === 'legal' || label.includes('lawful')) && mission.illegal === true);
}

function addTag(parent, label, kind = '') {
  if (!label) return;
  parent.append(node('span', `mission-tag${kind ? ` ${kind}` : ''}`, label));
}

function addValue(parent, label, value) {
  const item = node('div', 'mission-summary-item');
  const valueElement = value instanceof Node ? value : node('strong', 'mission-value', value === null || value === undefined || value === '' ? NO_DATA : value);
  item.append(node('span', 'mission-label', label), valueElement);
  parent.append(item);
}

function addLinks(footer, mission) {
  const official = /^https:\/\/api\.star-citizen\.wiki\/missions\//.test(asText(mission.web_url))
    ? asText(mission.web_url) : '';
  const api = /^https:\/\/api\.star-citizen\.wiki\/api\/missions\//.test(asText(mission.link))
    ? asText(mission.link) : '';
  const source = node('span', '', '资料来源：Star Citizen Wiki API');
  footer.append(source);
  const links = node('span');
  if (official) {
    const link = node('a', '', '查看任务条目 ↗');
    link.href = official;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    links.append(link);
  }
  if (official && api) links.append(document.createTextNode('　·　'));
  if (api) {
    const link = node('a', '', 'API 原始记录 ↗');
    link.href = api;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    links.append(link);
  }
  footer.append(links);
}

function addListSection(parent, title, values, glossaryTrie) {
  const names = getNames(values);
  const list = node('div', 'mission-facts');
  if (!names.length) appendFact(list, '数据', NO_DATA);
  else names.forEach((name, index) => appendFact(list, `项目 ${index + 1}`, exactGlossaryTerm(name, glossaryTrie)));
  parent.append(section(title, list));
}

async function translateCardMetadata(card, state, translator, indexes, detailsOnly = false) {
  const candidates = card.querySelectorAll('.mission-kicker, .mission-value, .mission-standing-name, .mission-rep-label > span, .mission-tag, .mission-tag-value');
  for (const element of candidates) {
    if (element.matches('[translate="no"], .mission-no-translate') || element.closest('[translate="no"], .mission-no-translate')) continue;
    if (Boolean(element.closest('.mission-details')) !== detailsOnly) continue;
    const source = element.textContent.trim();
    if (!source || !/[A-Za-z]{2,}/.test(source) || /[\u3400-\u9fff]/.test(source)) continue;
    const glossaryTranslation = exactGlossaryTerm(source, indexes.english);
    let translated = glossaryTranslation;
    if (glossaryTranslation === source) {
      try {
        translated = await translateProtected(source, translator, indexes.english, true);
      } catch (error) {
        continue;
      }
    }
    state.translatedMetadata ||= new Map();
    state.translatedMetadata.set(element, { source, translated });
    if (state.mode !== 'original') {
      element.textContent = translated;
      element.lang = 'zh';
      protectKnownTerms(element, indexes);
    }
  }
}

function ensureCardMetadataTranslated(card, state, translator, indexes, detailsOnly = false) {
  const promiseKey = detailsOnly ? 'detailsMetadataPromise' : 'metadataPromise';
  if (!state[promiseKey]) {
    state[promiseKey] = translateCardMetadata(card, state, translator, indexes, detailsOnly).catch(() => {});
  }
  return state[promiseKey];
}

function createTaskCard(mission, glossary) {
  const card = node('article', 'mission-card');
  const state = {
    sourceTitle: asText(mission.title, NO_DATA),
    translatedTitle: exactGlossaryTerm(asText(mission.title, NO_DATA), glossary.english),
    sourceDescription: getDescription(mission),
    translatedDescription: '',
    mode: 'translated',
    descriptionPromise: null,
    translatedMetadata: new Map(),
    metadataPromise: null,
    detailsMetadataPromise: null,
    glossary,
  };
  card._missionState = state;

  const head = node('header', 'mission-card-head');
  head.append(node('div', 'mission-mark', '✦'));
  const titleBox = node('div');
  const kickerText = [asText(mission.reward_scope), asText(mission.mission_giver)].filter(Boolean).join(' · ')
    || NO_DATA;
  const title = node('h3', 'mission-title', state.translatedTitle || state.sourceTitle);
  const titleSource = node('div', 'mission-title-source', `API 原文：${state.sourceTitle}`);
  titleBox.append(node('div', 'mission-kicker', kickerText), title, titleSource);
  head.append(titleBox);
  const version = asText(mission.version || mission.game_version);
  head.append(node('span', 'mission-version', version || NO_DATA));
  card.append(head);

  const body = node('div', 'mission-card-body');
  const tags = node('div', 'mission-tags');
  const typeTag = exactGlossaryTerm(asText(mission.reward_scope), glossary.english);
  addTag(tags, typeTag || NO_DATA);
  const legalityLabel = asText(mission.legality_label, NO_DATA);
  const legalityTag = node('span', `mission-tag${/illegal/i.test(legalityLabel) ? ' warn' : ''}`);
  legalityTag.append(node('span', '', 'API 标记：'),
    node('span', 'mission-tag-value', exactGlossaryTerm(legalityLabel, glossary.english)));
  tags.append(legalityTag);
  if (mission.released === true) addTag(tags, '已发布', 'good');
  else if (mission.released === false) addTag(tags, '未发布', 'warn');
  else addTag(tags, `发布状态：${NO_DATA}`);
  if (mission.once_only === true) addTag(tags, '一次性');
  if (mission.shareable === true) addTag(tags, '可分享');
  if (mission.has_combat === true) addTag(tags, '含战斗', 'warn');
  body.append(tags);

  const summary = node('div', 'mission-summary');
  addValue(summary, '奖励金额', rewardText(mission));
  addValue(summary, '任务发布者', exactGlossaryTerm(mission.mission_giver, glossary.english) || NO_DATA);
  addValue(summary, '星系 / 地点', getLocations(mission).map((name) => exactGlossaryTerm(name, glossary.english)).join('、') || NO_DATA);
  addValue(summary, '最高玩家数', Number.isFinite(mission.max_players_per_instance) ? `${mission.max_players_per_instance} 人` : NO_DATA);
  body.append(summary);

  const details = node('details', 'mission-details');
  const detailsSummary = node('summary', '', '展开任务说明、接取条件与完整数据');
  details.append(detailsSummary);
  const detailsContent = node('div', 'mission-details-inner');
  const descriptionSection = node('section', 'mission-section');
  const descriptionHeading = node('h4', 'mission-section-heading');
  descriptionHeading.append(node('span', '', '任务说明'));
  const originalButton = node('button', 'mission-original-button', '查看原文');
  originalButton.type = 'button';
  originalButton.disabled = true;
  const description = node('div', 'mission-description', state.sourceDescription);
  description.setAttribute('lang', 'en');
  const translationNote = node('p', 'mission-data-note');
  translationNote.hidden = true;
  descriptionHeading.append(originalButton);
  descriptionSection.append(descriptionHeading, description, translationNote);
  detailsContent.append(descriptionSection);

  const conditions = [
    ['任务发布者', exactGlossaryTerm(mission.mission_giver, glossary.english)],
    ['关联阵营', exactGlossaryTerm(mission.faction?.name, glossary.english)],
    ['阵营总部', exactGlossaryTerm(mission.faction?.headquarters, glossary.english)],
    ['关联区域', exactGlossaryTerm(mission.faction?.area, glossary.english)],
    ['任务地点', getLocations(mission).map((name) => exactGlossaryTerm(name, glossary.english)).join('、')],
    ['最低声望', formatStanding(mission.min_standing)],
    ['最高声望', formatStanding(mission.max_standing)],
    ['声望前置条件', asText(mission.reputation_prerequisite)],
    ['前置任务', typeof mission.has_prerequisites === 'boolean' ? booleanText(mission.has_prerequisites) : null],
    ['一次性任务', typeof mission.once_only === 'boolean' ? booleanText(mission.once_only) : null],
    ['犯罪等级要求', Number.isFinite(mission.min_crime_stat) || Number.isFinite(mission.max_crime_stat)
      ? `${Number.isFinite(mission.min_crime_stat) ? mission.min_crime_stat : NO_DATA} – ${Number.isFinite(mission.max_crime_stat) ? mission.max_crime_stat : NO_DATA}` : NO_DATA],
    ['分享任务', typeof mission.shareable === 'boolean' ? booleanText(mission.shareable) : null],
  ];
  detailsContent.append(section('接取条件与地点', factGrid(conditions)));

  const gain = Array.isArray(mission.reputation_gained) ? mission.reputation_gained : [];
  const lost = Array.isArray(mission.reputation_lost) ? mission.reputation_lost : [];
  const reputationEntries = [...gain.map((entry) => ({ ...entry, direction: '获得' })),
    ...lost.map((entry) => ({ ...entry, direction: '损失' }))];
  {
    const repList = reputationEntries.length ? node('div', 'mission-reps') : node('div', 'mission-facts');
    if (!reputationEntries.length) appendFact(repList, '数据', NO_DATA);
    for (const entry of reputationEntries) {
      const row = node('div', 'mission-rep');
      const label = node('span', 'mission-rep-label');
      label.append(document.createTextNode(`${entry.direction} · `),
        node('span', '', exactGlossaryTerm(entry.faction, glossary.english) || NO_DATA),
        document.createTextNode(' · '),
        node('span', '', exactGlossaryTerm(entry.scope, glossary.english) || asText(entry.scope, NO_DATA)));
      row.append(label);
      const amount = Number(entry.amount);
      row.append(node('strong', '', entry.amount !== null && entry.amount !== undefined && entry.amount !== '' && Number.isFinite(amount)
        ? `${amount > 0 && entry.direction === '获得' ? '+' : ''}${formatNumber(amount)}` : NO_DATA));
      repList.append(row);
    }
    detailsContent.append(section('声望变化', repList));
  }

  const standings = mission.faction?.reputation_ladder?.standings;
  {
    const standingGrid = node('div', 'mission-standings');
    for (const standing of Array.isArray(standings) ? standings : []) {
      const item = node('div', 'mission-standing');
      item.append(node('span', 'mission-standing-name', exactGlossaryTerm(standing.display_name || standing.name, glossary.english) || NO_DATA));
      item.append(node('strong', 'mission-standing-value', Number.isFinite(standing.min_reputation) ? formatNumber(standing.min_reputation) : NO_DATA));
      standingGrid.append(item);
    }
    if (!standingGrid.childElementCount) {
      const missing = node('div', 'mission-standing');
      missing.append(node('span', 'mission-standing-name', NO_DATA), node('strong', 'mission-standing-value', NO_DATA));
      standingGrid.append(missing);
    }
    body.append(section('阵营声望等级', standingGrid));
  }

  const limitationEntries = [
    ['任务持续时间', Number.isFinite(mission.time_to_complete_minutes) ? `${mission.time_to_complete_minutes} 分钟` : asText(mission.lifetime)],
    ['放弃后可否重新接取', typeof mission.reaccept_after_abandoning === 'boolean' ? booleanText(mission.reaccept_after_abandoning) : null],
    ['失败后可否重新接取', typeof mission.reaccept_after_failing === 'boolean' ? booleanText(mission.reaccept_after_failing) : null],
    ['变为罪犯后任务失败', typeof mission.fail_if_became_criminal === 'boolean' ? booleanText(mission.fail_if_became_criminal) : null],
    ['监狱中可接取', typeof mission.available_in_prison === 'boolean' ? booleanText(mission.available_in_prison) : null],
    ['最多并行实例', Number.isFinite(mission.max_instances_per_player) ? (mission.max_instances_per_player < 0 ? '不设上限' : `${mission.max_instances_per_player}`) : null],
    ['任务包含战斗', typeof mission.has_combat === 'boolean' ? booleanText(mission.has_combat) : null],
    ['包含防守目标', typeof mission.has_defend_objective === 'boolean' ? booleanText(mission.has_defend_objective) : null],
    ['犯罪等级下限', Number.isFinite(mission.min_crime_stat) ? mission.min_crime_stat : null],
    ['犯罪等级上限', Number.isFinite(mission.max_crime_stat) ? mission.max_crime_stat : null],
    ...cooldownFacts(mission.cooldown),
  ];
  const limitationGrid = factGrid(limitationEntries);
  const limitationSection = section('任务限制与周期数据', limitationGrid);
  if (hasLegalityConflict(mission)) {
    limitationSection.append(node('p', 'mission-data-note', '注意：API 的 legality_label 与 illegal 字段不一致；本卡分别照录，不据此推导其他结论。'));
  }
  if (limitationGrid.childElementCount || limitationSection.querySelector('.mission-data-note')) {
    body.insertBefore(limitationSection, summary.nextSibling);
  }

  addListSection(detailsContent, '任务奖励物品', mission.reward_items, glossary.english);
  addListSection(detailsContent, '相关蓝图', mission.blueprints, glossary.english);
  addListSection(detailsContent, '货运订单摘要', mission.hauling_orders || mission.hauling_summary, glossary.english);

  details.append(detailsContent);
  body.append(details);
  card.append(body);

  const footer = node('footer', 'mission-card-foot');
  addLinks(footer, mission);
  card.append(footer);

  originalButton.addEventListener('click', () => {
    if (!state.translatedDescription) return;
    state.mode = state.mode === 'original' ? 'translated' : 'original';
    originalButton.textContent = state.mode === 'original' ? '查看中文译文' : '查看原文';
    title.textContent = state.mode === 'original' ? state.sourceTitle : (state.translatedTitle || state.sourceTitle);
    titleSource.textContent = state.mode === 'original'
      ? `中文译文：${state.translatedTitle || '尚未生成'}`
      : `API 原文：${state.sourceTitle}`;
    description.textContent = state.mode === 'original' ? state.sourceDescription : state.translatedDescription;
    title.lang = state.mode === 'original' ? 'en' : 'zh';
    description.lang = state.mode === 'original' ? 'en' : 'zh';
    for (const [element, values] of state.translatedMetadata) {
      element.textContent = state.mode === 'original' ? values.source : values.translated;
      element.lang = state.mode === 'original' ? 'en' : 'zh';
    }
    protectKnownTerms(card, state.glossary);
  });

  details.addEventListener('toggle', () => {
    if (!details.open || state.descriptionPromise) return;
    state.descriptionPromise = Promise.resolve().then(async () => {
      const [translator, indexes] = await Promise.all([state.getTranslator(), state.getGlossary()]);
      if (!translator || !indexes) {
        description.textContent = state.sourceDescription;
        description.lang = 'en';
        protectKnownTerms(description, indexes || state.glossary);
        translationNote.hidden = false;
        translationNote.textContent = '本机翻译当前不可用，任务说明保留 API 英文原文。';
        return;
      }
      const translated = await translateProtected(state.sourceDescription, translator, indexes.english, true);
      state.translatedDescription = translated;
      description.textContent = state.mode === 'original' ? state.sourceDescription : translated;
      description.lang = state.mode === 'original' ? 'en' : 'zh';
      protectKnownTerms(description, indexes);
      void ensureCardMetadataTranslated(card, state, translator, indexes, true);
      translationNote.hidden = true;
      originalButton.disabled = false;
      if (state.mode === 'original') originalButton.textContent = '查看中文译文';
    }).catch(() => {
      description.textContent = state.sourceDescription;
      description.lang = 'en';
      protectKnownTerms(description, state.glossary);
      translationNote.hidden = false;
      translationNote.textContent = '本机翻译失败，任务说明保留 API 英文原文。';
    });
  });

  return { card, state, title, titleSource, originalButton };
}

function validSnapshotManifest(manifest) {
  return manifest && manifest.schemaVersion === 1
    && typeof manifest.snapshotId === 'string' && /^\d{8}T\d{6}Z$/.test(manifest.snapshotId)
    && typeof manifest.updatedAt === 'string' && Number.isFinite(Date.parse(manifest.updatedAt))
    && Number.isInteger(manifest.pageCount) && manifest.pageCount > 0 && manifest.pageCount <= 5000
    && SUPPORTED_SNAPSHOT_PAGE_SIZES.has(manifest.pageSize)
    && Number.isInteger(manifest.total) && manifest.total > 0 && manifest.total <= 5000
    && manifest.pageCount === Math.ceil(manifest.total / manifest.pageSize);
}

function validSnapshotPage(payload, page, manifest) {
  return payload && Array.isArray(payload.data) && payload.data.length <= manifest.pageSize
    && payload.data.every((mission) => mission && typeof mission.uuid === 'string'
      && typeof mission.title === 'string' && mission.title.length <= 300)
    && payload.meta && payload.meta.current_page === page
    && payload.meta.last_page === manifest.pageCount && payload.meta.total === manifest.total;
}

async function fetchSnapshotJson(url, signal, label) {
  const response = await fetch(url, {
    headers: { Accept: 'application/json' },
    signal,
    cache: 'default',
  });
  if (!response.ok) throw new Error(`${label}读取失败（HTTP ${response.status}）。`);
  const contentType = response.headers.get('Content-Type') || '';
  if (!/application\/json/i.test(contentType)) throw new Error(`${label}返回的不是 JSON。`);
  try {
    return await response.json();
  } catch {
    throw new Error(`${label}内容无法解析。`);
  }
}

async function loadMissionSnapshot(signal) {
  if (missionSnapshotCache && Date.now() - missionSnapshotCache.manifestFetchedAt < SNAPSHOT_MANIFEST_TTL) {
    return missionSnapshotCache;
  }
  try {
    const manifestUrl = new URL('latest.json', `${SNAPSHOT_BASE_URL}/`);
    const manifest = await fetchSnapshotJson(manifestUrl, signal, '任务快照索引');
    if (!validSnapshotManifest(manifest)) throw new Error('任务快照索引格式不正确。');
    if (missionSnapshotCache?.snapshotId === manifest.snapshotId
        && missionSnapshotCache.pageSize === manifest.pageSize
        && missionSnapshotCache.pageCount === manifest.pageCount
        && missionSnapshotCache.total === manifest.total) {
      missionSnapshotCache = { ...missionSnapshotCache, updatedAt: manifest.updatedAt, manifestFetchedAt: Date.now(), stale: false };
      return missionSnapshotCache;
    }
    missionSnapshotCache = {
      snapshotId: manifest.snapshotId,
      updatedAt: manifest.updatedAt,
      total: manifest.total,
      pageCount: manifest.pageCount,
      pageSize: manifest.pageSize,
      pages: new Map(),
      pendingPages: new Map(),
      manifestFetchedAt: Date.now(),
      stale: false,
    };
    return missionSnapshotCache;
  } catch (error) {
    if (error?.name !== 'AbortError' && missionSnapshotCache) {
      return { ...missionSnapshotCache, stale: true };
    }
    throw error;
  }
}

async function loadSnapshotPage(snapshot, page, signal) {
  if (!Number.isInteger(page) || page < 1 || page > snapshot.pageCount) {
    throw new Error(`任务数据页码超出范围（1–${snapshot.pageCount}）。`);
  }
  if (snapshot.pages.has(page)) return snapshot.pages.get(page);
  const pending = snapshot.pendingPages.get(page);
  if (pending && !pending.signal?.aborted) return pending.promise;
  if (pending) snapshot.pendingPages.delete(page);

  const task = (async () => {
    const pageUrl = new URL(`snapshots/${snapshot.snapshotId}/page-${page}.json`, `${SNAPSHOT_BASE_URL}/`);
    const payload = await fetchSnapshotJson(pageUrl, signal, `任务数据第 ${page} 页`);
    if (!validSnapshotPage(payload, page, snapshot)) throw new Error(`任务数据第 ${page} 页格式或版本不匹配。`);
    snapshot.pages.set(page, payload);
    return payload;
  })();
  const pendingPage = { promise: task, signal };
  snapshot.pendingPages.set(page, pendingPage);
  try {
    return await task;
  } finally {
    if (snapshot.pendingPages.get(page) === pendingPage) snapshot.pendingPages.delete(page);
  }
}

async function loadAllSnapshotPages(snapshot, signal, onProgress) {
  const pages = new Array(snapshot.pageCount);
  let nextPage = 1;
  let completed = 0;
  const workers = Array.from({ length: Math.min(SEARCH_PAGE_CONCURRENCY, snapshot.pageCount) }, async () => {
    while (nextPage <= snapshot.pageCount) {
      if (signal?.aborted) throw new DOMException('The operation was aborted.', 'AbortError');
      const page = nextPage++;
      pages[page - 1] = await loadSnapshotPage(snapshot, page, signal);
      completed += 1;
      onProgress?.(completed, snapshot.pageCount);
    }
  });
  await Promise.all(workers);
  return pages.flatMap((payload) => payload.data);
}

function setStatus(element, message, state = '') {
  element.className = `mission-status${state ? ` ${state}` : ''}`;
  element.textContent = message;
}

function isChineseQuery(text) {
  return /[\u3400-\u9fff]/.test(text);
}

function loadCachedPayload(cache, page, query) {
  return cache.get(`${page}\n${query.toLocaleLowerCase('en-US')}`);
}

function saveCachedPayload(cache, page, query, payload) {
  cache.set(`${page}\n${query.toLocaleLowerCase('en-US')}`, payload);
}

async function requestPage(page, query, requestSignal, onProgress) {
  const snapshot = await loadMissionSnapshot(requestSignal);
  const normalizedQuery = String(query || '').trim().toLocaleLowerCase('en-US');
  if (!normalizedQuery) {
    const displayPageCount = Math.max(1, Math.ceil(snapshot.total / PAGE_SIZE));
    const currentPage = Math.min(Math.max(1, page), displayPageCount);
    const firstRecord = (currentPage - 1) * PAGE_SIZE;
    const lastRecord = Math.min(firstRecord + PAGE_SIZE, snapshot.total);
    const firstSourcePage = Math.floor(firstRecord / snapshot.pageSize) + 1;
    const lastSourcePage = Math.floor((lastRecord - 1) / snapshot.pageSize) + 1;
    const data = [];
    for (let sourcePage = firstSourcePage; sourcePage <= lastSourcePage; sourcePage += 1) {
      const payload = await loadSnapshotPage(snapshot, sourcePage, requestSignal);
      const sourceStart = (sourcePage - 1) * snapshot.pageSize;
      const from = Math.max(firstRecord, sourceStart) - sourceStart;
      const to = Math.min(lastRecord, sourceStart + payload.data.length) - sourceStart;
      data.push(...payload.data.slice(from, to));
    }
    return {
      data,
      meta: { current_page: currentPage, last_page: displayPageCount, total: snapshot.total },
      _updatedAt: snapshot.updatedAt,
      _dataStale: snapshot.stale,
    };
  }

  const missions = await loadAllSnapshotPages(snapshot, requestSignal, onProgress);
  const matches = missions.filter((mission) => mission.title.toLocaleLowerCase('en-US').includes(normalizedQuery));
  const lastPage = Math.max(1, Math.ceil(matches.length / PAGE_SIZE));
  const currentPage = Math.min(Math.max(1, page), lastPage);
  const start = (currentPage - 1) * PAGE_SIZE;
  return {
    data: matches.slice(start, start + PAGE_SIZE),
    meta: { current_page: currentPage, last_page: lastPage, total: matches.length },
    _updatedAt: snapshot.updatedAt,
    _dataStale: snapshot.stale,
  };
}

async function translateTitles(cards, translator, indexes, isCurrent, onProgress) {
  let completed = 0;
  let cursor = 0;
  const workers = Array.from({ length: Math.min(2, cards.length) }, async () => {
    while (cursor < cards.length && isCurrent()) {
      const index = cursor;
      cursor += 1;
      const entry = cards[index];
      try {
        entry.state.translatedTitle = await translateProtected(entry.state.sourceTitle, translator, indexes.english, true);
        if (!isCurrent()) return;
        if (entry.state.mode !== 'original') {
          entry.title.textContent = entry.state.translatedTitle;
          entry.title.lang = 'zh';
          protectKnownTerms(entry.title, indexes);
        }
        await ensureCardMetadataTranslated(entry.card, entry.state, translator, indexes);
        if (!isCurrent()) return;
      } catch (error) {
        entry.state.translatedTitle = entry.state.sourceTitle;
      }
      completed += 1;
      onProgress(completed, cards.length);
    }
  });
  await Promise.all(workers);
}

export async function openMissionTool(container) {
  const runId = ++runSequence;
  activeLifecycle?.abort();
  activeLifecycle = new AbortController();
  const lifecycleSignal = activeLifecycle.signal;
  ensureStyles();
  container.closest('.modal-content')?.classList.add('mission-modal');

  container.innerHTML = `
    <section class="mission-tool" aria-label="任务查询">
      <p class="mission-intro">浏览每日更新的任务数据快照。首次只显示当前 30 条，翻页时再读取对应快照页；提交搜索后才按需扫描全库。标题和展开后的任务说明使用浏览器本机翻译，游戏专有词先由本地术语表保护。</p>
      <form class="mission-search" role="search">
        <input type="search" name="q" maxlength="80" autocomplete="off" placeholder="输入中文或英文任务名" aria-label="任务名称">
        <button class="mission-action" type="submit">搜索任务</button>
        <button class="mission-action secondary" type="button" data-action="clear">清除条件</button>
      </form>
      <p class="mission-hint">中文检索词会在浏览器本机转换为英文再搜索每日快照；翻译模型首次使用可能需要浏览器下载。未提供本机翻译能力时，页面保留 API 原文。</p>
      <div class="mission-status" role="status" aria-live="polite">准备读取每日任务快照…</div>
      <div class="mission-results"></div>
      <nav class="mission-pages" aria-label="任务结果分页"></nav>
      <p class="mission-credit">任务数据与英文描述来自非官方社区项目 <a href="https://api.star-citizen.wiki/developers" target="_blank" rel="noopener noreferrer">Star Citizen Wiki API</a>，由服务器每日更新至 Cloudflare R2；浏览器直接读取 CDN 快照，不会逐次请求任务 API。页面不连接游戏账号，也不会接取任务。</p>
    </section>`;

  const form = container.querySelector('.mission-search');
  const input = form.querySelector('input');
  const status = container.querySelector('.mission-status');
  const results = container.querySelector('.mission-results');
  const pages = container.querySelector('.mission-pages');
  const overlay = document.getElementById('modal-overlay');
  const cancelOnClose = () => cancelMissionTool();
  document.getElementById('modal-close-btn')?.addEventListener('click', cancelOnClose, { signal: lifecycleSignal });
  overlay?.addEventListener('click', (event) => {
    if (event.target === overlay) cancelOnClose();
  }, { signal: lifecycleSignal });
  const cache = new Map();
  let requestSerial = 0;
  let activePage = 1;
  let activeQuery = '';
  let activeEntries = [];
  let activeRequestController = null;
  let glossaryIndexes = null;
  let chineseTranslatorTask = null;

  const glossaryTask = loadTermIndexes().then((indexes) => {
    glossaryIndexes = indexes;
    return indexes;
  }).catch(() => null);
  const translatorTask = createLocalTranslator('en', 'zh', (message) => {
    if (runId === runSequence && container.contains(status)) setStatus(status, message);
  }).then((translator) => {
    if (translator && runId !== runSequence) {
      translator.destroy?.();
      return null;
    }
    if (translator) activeTranslators.add(translator);
    return translator;
  });

  const isCurrentRun = () => runId === runSequence && container.contains(status);

  function getTaskStateTranslators() {
    return { getTranslator: () => translatorTask, getGlossary: () => glossaryTask };
  }

  function updatePagination(meta) {
    pages.replaceChildren();
    const lastPage = Math.max(1, meta.last_page);
    const noResults = meta.total === 0;
    const controls = [
      ['« 首页', 1, noResults || meta.current_page <= 1],
      ['‹ 上一页', meta.current_page - 1, noResults || meta.current_page <= 1],
      [`第 ${meta.current_page} / ${lastPage} 页`, null, true],
      ['下一页 ›', meta.current_page + 1, noResults || meta.current_page >= lastPage],
      ['末页 »', lastPage, noResults || meta.current_page >= lastPage],
    ];
    for (const [label, target, disabled] of controls) {
      if (target === null) {
        pages.append(node('span', 'mission-page-indicator', label));
        continue;
      }
      const button = node('button', 'mission-page-button', label);
      button.type = 'button';
      button.disabled = Boolean(disabled);
      button.addEventListener('click', () => void loadPage(target, activeQuery));
      pages.append(button);
    }
  }

  async function renderPayload(payload, page, query, serial) {
    if (!isCurrentRun() || serial !== requestSerial) return;
    const indexes = await glossaryTask;
    if (!isCurrentRun() || serial !== requestSerial) return;
    if (indexes) glossaryIndexes = indexes;
    activePage = page;
    activeQuery = query;
    results.replaceChildren();
    activeEntries = payload.data.map((mission) => {
      const entry = createTaskCard(mission, glossaryIndexes || { english: Object.create(null) });
      Object.assign(entry.state, getTaskStateTranslators());
      results.append(entry.card);
      if (glossaryIndexes) protectKnownTerms(entry.card, glossaryIndexes);
      return entry;
    });
    if (!activeEntries.length) {
      results.append(node('div', 'mission-empty', query ? '没有找到符合条件的任务，可以换一个任务名搜索。' : '当前没有可显示的任务。'));
    }

    const updatedTime = payload._updatedAt
      ? new Date(payload._updatedAt).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
      : '时间未知';
    const staleText = payload._dataStale ? ' · 暂用上次成功读取的快照' : '';
    const queryText = query ? ` · 搜索“${query}”` : '';
    const pageCount = Math.max(1, payload.meta.last_page);
    setStatus(status, `共 ${formatNumber(payload.meta.total)} 项${queryText} · 第 ${payload.meta.current_page}/${pageCount} 页 · 每页 ${PAGE_SIZE} 条 · 数据更新于 ${updatedTime}${staleText}`);
    updatePagination(payload.meta);

    const translator = await translatorTask;
    if (!isCurrentRun() || serial !== requestSerial) return;
    for (const entry of activeEntries) {
      entry.originalButton.title = translator && indexes
        ? '切换任务名称和任务说明的中文译文与 API 原文。'
        : '当前浏览器未提供本机翻译，正文保留 API 原文。';
    }
    if (!translator || !indexes) {
      setStatus(status, indexes ? '当前浏览器没有可用的本机英译中模型；描述保留 API 原文，识别到的术语仍按词库显示。可使用浏览器自身的整页翻译。' : '术语表暂时无法载入；任务原文仍可浏览。', 'warn');
      return;
    }
    await translateTitles(activeEntries, translator, indexes, () => isCurrentRun() && serial === requestSerial,
      (done, total) => setStatus(status, `共 ${formatNumber(payload.meta.total)} 项 · 第 ${payload.meta.current_page}/${pageCount} 页 · 本机翻译任务名称 ${done}/${total}…`));
    if (isCurrentRun() && serial === requestSerial) {
      setStatus(status, `共 ${formatNumber(payload.meta.total)} 项${queryText} · 第 ${payload.meta.current_page}/${pageCount} 页 · 每页 ${PAGE_SIZE} 条 · 数据更新于 ${updatedTime}${staleText} · 正文展开后自动翻译`);
    }
  }

  async function loadPage(page, query = activeQuery) {
    const serial = ++requestSerial;
    activeRequestController?.abort();
    activeRequestController = null;
    const cleanQuery = String(query || '').trim().slice(0, 80);
    const saved = loadCachedPayload(cache, page, cleanQuery);
    if (saved) {
      setStatus(status, '使用本次打开期间已读取的任务数据…');
      await renderPayload(saved, page, cleanQuery, serial);
      return;
    }

    results.replaceChildren(node('div', 'mission-empty', query ? '正在按需读取每日快照并搜索…' : `正在载入第 ${page} 页任务…`));
    pages.replaceChildren();
    setStatus(status, query
      ? `正在从${SNAPSHOT_SOURCE_LABEL}按需扫描快照，以搜索“${query}”…`
      : `正在从${SNAPSHOT_SOURCE_LABEL}读取结果第 ${page} 页（每页展示 ${PAGE_SIZE} 条）…`);
    const controller = new AbortController();
    activeRequestController = controller;
    const abortOnClose = () => controller.abort();
    lifecycleSignal.addEventListener('abort', abortOnClose, { once: true });
    try {
      const payload = await requestPage(page, cleanQuery, controller.signal, (loaded, total) => {
        if (isCurrentRun() && serial === requestSerial) setStatus(status, `全库搜索：读取每日快照 ${loaded}/${total} 页…`);
      });
      if (!isCurrentRun() || serial !== requestSerial) return;
      saveCachedPayload(cache, page, cleanQuery, payload);
      await renderPayload(payload, page, cleanQuery, serial);
    } catch (error) {
      if (!isCurrentRun() || serial !== requestSerial) return;
      results.replaceChildren(node('div', 'mission-empty', error.name === 'AbortError' ? '任务查询超时，请稍后重试。' : error.message));
      pages.replaceChildren();
      setStatus(status, '任务列表暂时无法载入。', 'error');
    } finally {
      lifecycleSignal.removeEventListener('abort', abortOnClose);
      if (activeRequestController === controller) activeRequestController = null;
    }
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const query = input.value.trim();
    if (query && query.length < 2) {
      setStatus(status, '至少输入 2 个字符再搜索。', 'warn');
      return;
    }
    if (!query) {
      await loadPage(1, '');
      return;
    }

    let upstreamQuery = query;
    if (isChineseQuery(query)) {
      setStatus(status, '正在用浏览器本机模型转换中文检索词…');
      if (!chineseTranslatorTask) {
        chineseTranslatorTask = createLocalTranslator('zh', 'en', (message) => {
          if (isCurrentRun()) setStatus(status, message);
        }).then((value) => {
          if (value && !isCurrentRun()) {
            value.destroy?.();
            return null;
          }
          if (value) activeTranslators.add(value);
          return value;
        });
      }
      const [translator, indexes] = await Promise.all([chineseTranslatorTask, glossaryTask]);
      if (!translator) {
        let glossaryQuery = query;
        if (indexes) {
          const prepared = protectText(query, indexes.chinese, false);
          glossaryQuery = prepared.restore(prepared.text).trim();
        }
        if (glossaryQuery && glossaryQuery !== query) {
          setStatus(status, `正在用本地术语表搜索“${glossaryQuery}”…`);
          await loadPage(1, glossaryQuery);
          return;
        }
        const localMatches = activeEntries.filter((entry) =>
          entry.state.translatedTitle.includes(query) || entry.state.sourceTitle.toLocaleLowerCase().includes(query.toLocaleLowerCase()));
        results.replaceChildren(...localMatches.map((entry) => entry.card));
        pages.replaceChildren();
        setStatus(status, localMatches.length
          ? `浏览器没有可用的中译英模型；仅在当前已载入的 ${activeEntries.length} 项中找到 ${localMatches.length} 项。`
          : '浏览器没有可用的中译英模型；请改用英文任务名搜索。', 'warn');
        return;
      }
      try {
        upstreamQuery = await translateProtected(query, translator, indexes.chinese, false);
      } catch (error) {
        setStatus(status, '中文检索词转换失败，请改用英文任务名。', 'error');
        return;
      }
      if (upstreamQuery.length > 80) upstreamQuery = upstreamQuery.slice(0, 80);
    }
    if (!isCurrentRun()) return;
    setStatus(status, `正在搜索任务名“${upstreamQuery}”…`);
    await loadPage(1, upstreamQuery);
  });

  container.querySelector('[data-action="clear"]')?.addEventListener('click', () => {
    input.value = '';
    void loadPage(1, '');
  });

  await loadPage(1, '');
}

export function cancelMissionTool() {
  runSequence += 1;
  activeLifecycle?.abort();
  activeLifecycle = null;
  for (const translator of activeTranslators) {
    try { translator.destroy?.(); } catch (error) {}
  }
  activeTranslators.clear();
}
