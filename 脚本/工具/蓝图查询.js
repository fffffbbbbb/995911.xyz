import { createMissionLoader, exactGlossaryTerm, loadMissionTranslationBundle, loadTermIndexes } from './任务查询.js?v=mission-query-44';
import { isFreshBlueprintRecord, readBlueprintCache, writeBlueprintCache } from './蓝图本地缓存.js?v=1';
import { loadBlueprintDetail, loadBlueprintItemPreview } from './蓝图接口.js?v=4';
import { loadBlueprintManifest, loadBlueprintPage, validBlueprintPage } from './蓝图分页.js?v=2';
import { BLUEPRINT_TYPES as TYPE_LABELS, BLUEPRINT_TERMS as TERMS } from '../数据/蓝图术语.js?v=1';

const STATIC_BLUEPRINT_BASE = '/脚本/数据/静态快照/v1/蓝图';
const CATALOG_URL = STATIC_BLUEPRINT_BASE + '/catalog.json';
const SEED_URL = '/脚本/数据/蓝图目录.json';
const BLUEPRINT_IMAGE_INDEX_URL = '/图片/蓝图成品/索引.json?v=1';
const PAGE_SIZE = 30;
const BASELINE = 500;
const RATINGS = [
  [299, '你做出来干嘛', '#f25f5c'], [499, '不如去商店买', '#f4a261'],
  [699, '能用了将就用', '#e9c46a'], [899, '这下好用多了', '#2a9d8f'],
  [1000, '建议当传家宝', '#c77dff'],
];
let catalogPromise;
let catalogRecord;
let blueprintImageIndexPromise;
let blueprintImageIndexPending = false;
let blueprintImageIndexRecord;
let activeTool = null;
const blueprintImageFallbackQueue = [];
const blueprintImageFallbackRequests = new Map();
let blueprintImageFallbackActive = 0;

function el(tag, className = '', text = '') {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== '' && text != null) node.textContent = String(text);
  return node;
}

function readableErrorMessage(error, fallback = '蓝图内容暂时无法载入，请稍后重试。') {
  if (typeof error === 'string' && error.trim()) return error.trim();
  const candidates = [error?.message, error?.error, error?.details?.message];
  return candidates.find((value) => typeof value === 'string' && value.trim())?.trim() || fallback;
}

function makeBlueprintLoader(message, detail, compact = true, options = {}) {
  const control = createMissionLoader(message, detail, compact, options);
  control.element.classList.add('bp-shared-loader');
  return control;
}

function button(text, className, action) {
  const node = el('button', className, text);
  node.type = 'button';
  node.addEventListener('click', action);
  return node;
}

function ensureStyles() {
  if (document.getElementById('blueprint-query-style')) return;
  const link = el('link');
  link.id = 'blueprint-query-style';
  link.rel = 'stylesheet';
  link.href = '/样式/蓝图查询.css?v=3';
  document.head.append(link);
}

function validCatalog(data) {
  return data?.schemaVersion === 1 && Number.isInteger(data.total) && data.total > 0
    && Array.isArray(data.items) && data.items.length === data.total
    && data.items.every((item) => typeof item?.uuid === 'string');
}

async function readCatalog(onNetwork) {
  let staticUrl = CATALOG_URL;
  try {
    const manifest = await loadBlueprintManifest(onNetwork);
    staticUrl += '?v=' + encodeURIComponent(manifest.sourceSha);
  } catch {}
  for (const url of [staticUrl, SEED_URL]) {
    try {
      if (url === staticUrl) onNetwork?.({ kind: 'catalog' });
      const response = await fetch(url, { signal: AbortSignal.timeout(8000), cache: 'default' });
      if (!response.ok) continue;
      const data = await response.json();
      if (validCatalog(data)) return { ...data, isSeed: url === SEED_URL };
    } catch {}
  }
  throw new Error('蓝图目录暂时无法载入，请稍后重试。');
}

function getCatalog(onNetwork) {
  if (isFreshBlueprintRecord(catalogRecord)) return Promise.resolve(catalogRecord.value);
  if (!catalogPromise) {
    catalogPromise = (async () => {
      const cached = await readBlueprintCache('catalog');
      if (cached && validCatalog(cached.value) && !cached.value.isSeed) {
        catalogRecord = cached;
        return cached.value;
      }
      const catalog = await readCatalog(onNetwork);
      // 备用静态快照不缓存 24 小时，以便恢复后及时读取最新目录。
      if (!catalog.isSeed) catalogRecord = await writeBlueprintCache('catalog', catalog);
      return catalog;
    })().finally(() => { catalogPromise = null; });
  }
  return catalogPromise;
}

function translate(source, state, uuid = '') {
  const text = String(source ?? '').trim();
  if (!text || state.original) return text;
  const contextual = TERMS.get(text) || TYPE_LABELS.get(text);
  if (contextual) return contextual;
  const saved = state.bundle?.blueprints?.[uuid]?.terms?.[text]
    || state.bundle?.blueprints?.[uuid]?.missions?.[text];
  if (saved) return saved;
  const glossary = exactGlossaryTerm(text, state.glossary?.english);
  if (glossary && glossary !== text) return glossary;
  return state.bundle?.blueprintTerms?.[text] || text;
}

function translateMissionTitle(mission, state, blueprintId) {
  if (state.original) return mission.title || '';
  const id = mission.uuid;
  return state.bundle?.tasks?.[id?.toLowerCase()]?.title || translate(mission.title, state, blueprintId);
}

function normalize(text) {
  return String(text || '').normalize('NFKC').toLocaleLowerCase().replace(/[\s_–—-]+/g, ' ').trim();
}

function itemCategory(item) {
  const type = item.type || '';
  const label = item.typeLabel || '';
  if (/armor|helmet|undersuit/i.test(type + ' ' + label)) return '防具';
  if (/weapon|gun|attachment|mining/i.test(type + ' ' + label)) return '工具与武器';
  if (/cooler|shield|powerplant|quantum|radar|docking|tractor|salvage/i.test(type + ' ' + label)) return '舰船设备';
  if (/shirt|jacket|shoes|clothing|legs/i.test(type + ' ' + label)) return '服饰';
  return '其他';
}

function displayName(item, state) {
  return translate(item.name, state, item.uuid) || '未命名蓝图';
}

function availabilityLabel(item) {
  return item.availableByDefault ? '默认可用' : item.missionCount > 0 ? '需任务解锁' : '非默认可用';
}

function searchText(item, state) {
  return normalize([item.name, displayName(item, state), item.className, item.key, item.type,
    item.typeLabel, translate(item.typeLabel, state, item.uuid), item.subType, itemCategory(item),
    ...(item.materials || []).flatMap((name) => [name, translate(name, state, item.uuid)])].join(' '));
}

function stillOpen(state) {
  return activeTool === state && state.root.isConnected && document.getElementById('modal-overlay')?.classList.contains('show');
}

function getDetailPage(state, item) {
  if (Number.isInteger(item.detailPage) && item.detailPage > 0) return item.detailPage;
  if (state.catalog?.items) {
    const index = state.catalog.items.findIndex((entry) => entry.uuid === item.uuid);
    if (index >= 0) return Math.floor(index / PAGE_SIZE) + 1;
  }
  if (state.currentListPage?.items?.some((entry) => entry.uuid === item.uuid)) {
    return Number.isInteger(state.currentListPage.page) ? state.currentListPage.page : state.page;
  }
  return 1;
}

function getBlueprintImageIndex(onNetwork) {
  if (blueprintImageIndexPending) return blueprintImageIndexPromise;
  if (isFreshBlueprintRecord(blueprintImageIndexRecord)) {
    return Promise.resolve(blueprintImageIndexRecord.value);
  }
  blueprintImageIndexPromise = null;
  if (!blueprintImageIndexPromise) {
    blueprintImageIndexPending = true;
    blueprintImageIndexPromise = (async () => {
      const cached = await readBlueprintCache('image-index');
      if (cached?.value && typeof cached.value === 'object' && !Array.isArray(cached.value)) {
        blueprintImageIndexRecord = cached;
        return cached.value;
      }
      onNetwork?.({ kind: 'image-index' });
      const response = await fetch(BLUEPRINT_IMAGE_INDEX_URL, { cache: 'default' });
      if (!response.ok) throw new Error('蓝图图片索引暂时不可用');
      const data = await response.json();
      if (data?.schemaVersion !== 1 || !data.items || typeof data.items !== 'object' || Array.isArray(data.items)) {
        throw new Error('蓝图图片索引格式不正确');
      }
      const clean = Object.create(null);
      for (const [uuid, file] of Object.entries(data.items)) {
        if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid)
            && typeof file === 'string' && /^[0-9a-f]{24}\.avif$/i.test(file)) clean[uuid.toLowerCase()] = file.toLowerCase();
      }
      blueprintImageIndexRecord = await writeBlueprintCache('image-index', clean);
      return clean;
    })().catch((error) => {
      blueprintImageIndexPromise = null;
      throw error;
    }).finally(() => { blueprintImageIndexPending = false; });
  }
  return blueprintImageIndexPromise;
}

async function mountBlueprintImages(container) {
  const images = [...container.querySelectorAll('img[data-output-item-uuid]')];
  if (!images.length) return;
  const useRemoteImage = (image) => {
    const remote = image.dataset.remoteImageUrl || '';
    try {
      const url = new URL(remote);
      if (url.protocol === 'https:' && url.hostname === 'media.starcitizen.tools'
          && !url.username && !url.password && image.dataset.remoteTried !== '1') {
        image.dataset.remoteTried = '1';
        image.src = url.href;
        return true;
      }
    } catch {}
    const head = image.closest('.bp-detail-head');
    image.remove();
    head?.classList.remove('has-cover');
    return false;
  };
  let index;
  try { index = await getBlueprintImageIndex(); }
  catch {
    for (const image of images) {
      if (image.closest('.bp-list-card')) queueBlueprintImageFallback(image);
      else useRemoteImage(image);
    }
    return;
  }
  if (!container.isConnected) return;
  for (const image of images) {
    if (!image.isConnected) continue;
    const file = index[image.dataset.outputItemUuid];
    if (!file) {
      if (!image.closest('.bp-list-card')) useRemoteImage(image);
      continue;
    }
    image.src = '/图片/蓝图成品/' + file;
  }
  const missing = images.filter((image) => image.isConnected && image.closest('.bp-list-card')
    && !index[image.dataset.outputItemUuid]);
  if (!missing.length) return;
  if (typeof IntersectionObserver === 'function') {
    const observer = new IntersectionObserver((entries) => {
      if (!container.isConnected) { observer.disconnect(); return; }
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        observer.unobserve(entry.target);
        queueBlueprintImageFallback(entry.target);
      }
    }, { root: container.closest('.modal-content') || null, rootMargin: '180px' });
    for (const image of missing) observer.observe(image);
  } else {
    for (const image of missing) queueBlueprintImageFallback(image);
  }
}

function queueBlueprintImageFallback(image) {
  const itemId = image.dataset.outputItemUuid || '';
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(itemId)
      || image.dataset.previewQueued === '1') return;
  image.dataset.previewQueued = '1';
  blueprintImageFallbackQueue.push(image);
  drainBlueprintImageFallbackQueue();
}

function drainBlueprintImageFallbackQueue() {
  while (blueprintImageFallbackActive < 3 && blueprintImageFallbackQueue.length) {
    const image = blueprintImageFallbackQueue.shift();
    if (!image?.isConnected) continue;
    blueprintImageFallbackActive += 1;
    const itemId = image.dataset.outputItemUuid;
    const visual = image.closest('.bp-card-visual');
    let request = blueprintImageFallbackRequests.get(itemId);
    let loaderControl = null;
    if (!request) {
      request = loadBlueprintItemPreview(itemId, { game_version: image.dataset.gameVersion || '' }, {
        onNetwork: () => {
          if (!visual?.isConnected || visual.querySelector('.bp-image-loader')) return;
          loaderControl = makeBlueprintLoader('正在读取成品图片', '正在查询蓝图对应图片…', true, { inline: true });
          loaderControl.element.classList.add('bp-image-loader');
          visual.append(loaderControl.element);
        },
      }).finally(() => blueprintImageFallbackRequests.delete(itemId));
      blueprintImageFallbackRequests.set(itemId, request);
    }
    request.then((preview) => {
      if (!image.isConnected) return;
      if (preview?.imageUrl) {
        image.dataset.remoteImageUrl = preview.imageUrl;
        useImageUrlForCard(image, preview.imageUrl);
      } else {
        image.remove();
      }
    }).catch(() => {
      if (image.isConnected) image.remove();
    }).finally(async () => {
      if (loaderControl) {
        try { await loaderControl.finish(); } catch {}
        loaderControl.cancel();
        loaderControl.element.remove();
      }
      visual?.querySelector('.bp-image-loader')?.remove();
      blueprintImageFallbackActive = Math.max(0, blueprintImageFallbackActive - 1);
      drainBlueprintImageFallbackQueue();
    });
  }
}

function useImageUrlForCard(image, value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.hostname === 'media.starcitizen.tools'
        && !url.username && !url.password && image.dataset.remoteTried !== '1') {
      image.dataset.remoteTried = '1';
      image.src = url.href;
      return true;
    }
  } catch {}
  image.remove();
  return false;
}

function showModalWidth() {
  document.querySelector('#modal-overlay .modal-content')?.classList.add('blueprint-query-modal');
}

function refreshLocalizedState(state) {
  if (!stillOpen(state)) return;
  if (state.catalog) {
    state.searchIndex = new Map(state.catalog.items.map((item) => {
      const text = searchText(item, state);
      return [item.uuid, { text, compact: text.replace(/ /g, '') }];
    }));
  }
  if (state.view === 'list') state.refreshList?.();
  else if (state.view === 'detail' && state.currentDetail && state.currentItem) {
    renderDetail(state, state.currentItem, state.currentDetail, false);
  } else if (state.view === 'detail' && state.currentItem) {
    const title = state.root.querySelector('.bp-detail-title');
    if (title) title.textContent = displayName(state.currentItem, state);
    for (const row of state.root.querySelectorAll('[data-blueprint-term]')) {
      row.textContent = translate(row.dataset.blueprintTerm, state, state.currentItem.uuid);
    }
  }
}

async function ensureSearchCatalog(state, onNetwork) {
  if (state.catalog) return state.catalog;
  if (!state.catalogTask) {
    state.catalogTask = getCatalog(onNetwork).then((catalog) => {
      state.catalog = catalog;
      state.searchIndex = new Map(catalog.items.map((item) => {
        const text = searchText(item, state);
        return [item.uuid, { text, compact: text.replace(/ /g, '') }];
      }));
      return catalog;
    }).finally(() => { state.catalogTask = null; });
  }
  return state.catalogTask;
}

function renderList(state) {
  state.view = 'list';
  state.original = false;
  state.currentDetail = null;
  state.currentItem = null;
  state.detailController?.abort();
  const shell = el('div', 'bp-query');
  const toolbar = el('div', 'bp-toolbar');
  const search = el('input', 'bp-search');
  search.type = 'search';
  search.placeholder = '搜索蓝图、材料或英文名称';
  search.value = state.query;
  search.setAttribute('aria-label', '搜索蓝图、材料或英文名称');
  const category = el('select', 'bp-select');
  category.setAttribute('aria-label', '蓝图分类');
  for (const label of ['全部分类', '防具', '舰船设备', '工具与武器', '服饰', '其他']) {
    const option = el('option', '', label);
    option.value = label === '全部分类' ? '' : label;
    category.append(option);
  }
  category.value = state.category;
  const type = el('select', 'bp-select');
  type.setAttribute('aria-label', '物品类型');
  function fillTypes() {
    type.replaceChildren();
    const all = el('option', '', '全部类型');
    all.value = '';
    type.append(all);
    const source = state.catalog && state.category
      ? state.catalog.items.filter((item) => itemCategory(item) === state.category).map((item) => item.typeLabel)
      : state.firstPage.typeLabels;
    const labels = [...new Set(source.filter(Boolean))]
      .sort((a, b) => translate(a, state).localeCompare(translate(b, state), 'zh-CN'));
    for (const label of labels) {
      const option = el('option', '', translate(label, state));
      option.value = label;
      type.append(option);
    }
    type.value = state.type;
  }
  fillTypes();
  const availableLabel = el('label', 'bp-check');
  const available = el('input');
  available.type = 'checkbox';
  available.checked = state.available;
  availableLabel.append(available, document.createTextNode(' 默认可用'));
  toolbar.append(search, category, type, availableLabel);
  const status = el('div', 'bp-list-status');
  status.setAttribute('aria-live', 'polite');
  const grid = el('div', 'bp-list-grid');
  const pager = el('div', 'bp-pager');
  shell.append(toolbar, status, grid, pager);
  state.root.replaceChildren(shell);
  let timer;
  let sequence = 0;
  async function update() {
    const current = ++sequence;
    state.listLoader?.cancel();
    state.listLoader = null;
    const words = normalize(state.query).split(' ').filter(Boolean);
    const filtered = Boolean(words.length || state.category || state.type || state.available);
    let rows, total, pages, seed;
    try {
      const showNetworkLoader = (request = {}) => {
        if (!shell.isConnected) return;
        status.textContent = request.kind === 'catalog'
          ? '正在读取完整蓝图目录…' : '正在读取蓝图数据…';
        const detail = request.kind === 'catalog' ? '正在载入完整目录以整理搜索条件…' : '正在读取蓝图分页…';
        if (!state.listLoader) {
          state.listLoader = makeBlueprintLoader('正在读取蓝图数据', detail, true);
          grid.replaceChildren(state.listLoader.element);
        } else state.listLoader.update('正在读取蓝图数据', detail);
      };
      if (filtered) {
        if (!state.catalog) status.textContent = '正在载入完整目录以搜索与筛选…';
        const catalog = await ensureSearchCatalog(state, showNetworkLoader);
        if (current !== sequence || !shell.isConnected || state.view !== 'list') {
          state.listLoader?.cancel();
          return;
        }
        const matches = catalog.items.filter((item) => {
          if (state.category && itemCategory(item) !== state.category) return false;
          if (state.type && item.typeLabel !== state.type) return false;
          if (state.available && !item.availableByDefault) return false;
          const index = state.searchIndex.get(item.uuid);
          return !words.length || words.every((word) => index.text.includes(word) || index.compact.includes(word));
        });
        total = matches.length;
        pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
        state.page = Math.min(pages, Math.max(1, state.page));
        rows = matches.slice((state.page - 1) * PAGE_SIZE, state.page * PAGE_SIZE);
        seed = catalog.isSeed;
        fillTypes();
      } else {
        if (state.page !== 1) status.textContent = '正在载入第 ' + state.page + ' 页…';
        const page = state.page === 1 ? state.firstPage
          : await loadBlueprintPage(state.page, getCatalog, showNetworkLoader);
        if (current !== sequence || !shell.isConnected || state.view !== 'list') {
          state.listLoader?.cancel();
          return;
        }
        state.currentListPage = page;
        rows = page.items; total = page.total; pages = page.pages; seed = page.isSeed;
      }
    } catch (error) {
      if (current !== sequence || !shell.isConnected) return;
      state.listLoader?.cancel();
      state.listLoader = null;
      status.textContent = '蓝图目录载入失败';
      grid.replaceChildren(el('div', 'bp-empty', readableErrorMessage(error, '请稍后重试')),
        button('重试', 'bp-page-button', update));
      pager.replaceChildren();
      return;
    }
    if (state.listLoader) {
      const loader = state.listLoader;
      await loader.finish();
      if (state.listLoader === loader) state.listLoader = null;
      if (current !== sequence || !shell.isConnected || state.view !== 'list') return;
    }
    status.textContent = '共 ' + total + ' 条 · 第 ' + state.page + ' / ' + pages + ' 页'
      + (seed ? ' · 本站目录快照' : '');
    grid.replaceChildren();
    for (const item of rows) {
      const card = button('', 'bp-list-card', () => openDetail(state, item));
      const visual = el('span', 'bp-card-visual');
      const mark = el('span', 'bp-card-mark', '⬡');
      const image = el('img', 'bp-card-image');
      image.alt = '';
      image.loading = 'lazy';
      image.decoding = 'async';
      image.style.visibility = 'hidden';
      image.dataset.outputItemUuid = String(item.outputItemUuid || '').toLowerCase();
      image.dataset.gameVersion = String(item.version || '');
      image.addEventListener('load', () => {
        if (image.isConnected) { mark.hidden = true; image.style.visibility = 'visible'; }
      });
      image.addEventListener('error', () => {
        const localImage = image.src && new URL(image.src, location.href).origin === location.origin;
        if (localImage && image.closest('.bp-list-card') && image.dataset.previewQueued !== '1') {
          queueBlueprintImageFallback(image);
        } else {
          image.remove();
        }
      });
      visual.append(mark, image);
      const copy = el('span', 'bp-card-copy');
      copy.append(el('strong', 'bp-card-title', displayName(item, state)));
      const raw = item.name || item.key || item.uuid;
      if (raw !== displayName(item, state)) copy.append(el('span', 'bp-card-original', raw));
      const tags = el('span', 'bp-tags');
      tags.append(el('span', 'bp-tag', translate(item.typeLabel, state) || '未分类'));
      tags.append(el('span', item.availableByDefault ? 'bp-tag green' : 'bp-tag gold', availabilityLabel(item)));
      if (item.grade != null && item.grade !== '') tags.append(el('span', 'bp-tag muted', '等级 ' + item.grade));
      copy.append(tags);
      card.append(visual, copy, el('span', 'bp-chevron', '›'));
      grid.append(card);
    }
    void mountBlueprintImages(grid);
    if (!rows.length) grid.append(el('div', 'bp-empty', '没有找到匹配的蓝图，请调整搜索或筛选条件。'));
    pager.replaceChildren();
    const go = (page) => { state.page = page; update(); shell.scrollIntoView({ block: 'start' }); };
    for (const [label, page, disabled] of [
      ['«', 1, state.page === 1], ['上一页', state.page - 1, state.page === 1],
    ]) {
      const b = button(label, 'bp-page-button', () => go(page)); b.disabled = disabled; pager.append(b);
    }
    const number = el('input', 'bp-page-input');
    number.type = 'number'; number.min = '1'; number.max = String(pages); number.value = String(state.page);
    number.setAttribute('aria-label', '跳转页码');
    number.addEventListener('change', () => go(Math.min(pages, Math.max(1, Number.parseInt(number.value, 10) || 1))));
    pager.append(number, el('span', 'bp-page-total', '/ ' + pages));
    for (const [label, page, disabled] of [
      ['下一页', state.page + 1, state.page === pages], ['»', pages, state.page === pages],
    ]) {
      const b = button(label, 'bp-page-button', () => go(page)); b.disabled = disabled; pager.append(b);
    }
  }
  search.addEventListener('input', () => {
    state.query = search.value; state.page = 1; sequence++;
    clearTimeout(timer); timer = setTimeout(update, 160);
  });
  category.addEventListener('change', () => {
    state.category = category.value; state.type = ''; state.page = 1; fillTypes(); update();
  });
  type.addEventListener('change', () => { state.type = type.value; state.page = 1; update(); });
  available.addEventListener('change', () => { state.available = available.checked; state.page = 1; update(); });
  state.refreshList = () => {
    if (!shell.isConnected || state.view !== 'list') return;
    fillTypes();
    void update();
  };
  update();
}

function quantity(input) {
  if (Number.isFinite(input?.quantity_scu)) return input.quantity_scu + ' SCU';
  if (Number.isFinite(input?.quantity)) return '× ' + input.quantity;
  return '未知';
}

function rating(value) {
  return RATINGS.find(([max]) => value <= max) || RATINGS.at(-1);
}

function modifierAt(modifier, quality) {
  const segments = Array.isArray(modifier?.value_segments) ? modifier.value_segments : [];
  const segment = segments.find((part) => quality >= part.quality_min && quality <= part.quality_max);
  let min, max, start, end;
  if (segment) {
    min = segment.quality_min; max = segment.quality_max;
    start = segment.modifier_at_start; end = segment.modifier_at_end;
  } else {
    if (segments.length || modifier?.value_range_type !== 'linear') return null;
    min = modifier.quality_range?.min; max = modifier.quality_range?.max;
    start = modifier.modifier_range?.at_min_quality; end = modifier.modifier_range?.at_max_quality;
  }
  if (![min, max, start, end].every(Number.isFinite)) return null;
  if (max === min) return start;
  const fraction = Math.max(0, Math.min(1, (quality - min) / (max - min)));
  return start + (end - start) * fraction;
}

function qualityBounds(aspect) {
  const max = Math.max(0, Math.min(1000, Number.isFinite(aspect.slider_max) ? aspect.slider_max : 1000));
  const min = Math.min(max, Math.max(0, Number.isFinite(aspect.slider_min) ? aspect.slider_min : 0,
    Number.isFinite(aspect.input?.min_quality) ? aspect.input.min_quality : 0));
  const initial = Math.max(min, Math.min(max, Number.isFinite(aspect.initial_quality) ? aspect.initial_quality : BASELINE));
  return { min, max, initial };
}

function flattenRequirements(groups) {
  const aspects = [];
  const aspectGroups = [];
  function visit(group, inherited = []) {
    const modifiers = group.modifiers?.length ? group.modifiers : inherited;
    const indexes = [];
    for (const child of group.children || []) {
      if (Array.isArray(child.children)) visit(child, modifiers);
      else if (child.name) {
        const index = aspects.length;
        aspects.push({ name: group.name || child.name, input: child, modifiers: child.modifiers?.length ? child.modifiers : modifiers,
          initial_quality: BASELINE, slider_min: child.min_quality ?? 0, slider_max: 1000, is_selected: true });
        indexes.push(index);
      }
    }
    if (indexes.length) aspectGroups.push({
      key: group.key || 'group-' + indexes[0], name: group.name || '',
      aspect_indexes: indexes, required_count: group.required_count ?? indexes.length,
    });
  }
  for (const group of groups || []) visit(group);
  return { aspects, aspectGroups };
}

function prepareDetail(data, tierIndex = 0, preview = null) {
  const tier = data.tiers?.[tierIndex];
  const provided = tierIndex === 0 ? data.aspects?.aspects : null;
  const fallback = !Array.isArray(provided) || !provided.length
    ? flattenRequirements(tier?.requirements?.children || data.requirement_groups || []) : null;
  const aspects = fallback?.aspects || provided;
  let groups = fallback?.aspectGroups || data.aspects?.aspect_groups || [];
  if (!groups.length) groups = aspects.map((aspect, index) => ({ name: aspect.name, aspect_indexes: [index], required_count: 1 }));
  const selected = new Set();
  for (const group of groups) {
    const indexes = (group.aspect_indexes || []).filter((index) => aspects[index]);
    const count = Math.min(indexes.length, Math.max(1, Number(group.required_count) || 1));
    const defaults = indexes.filter((index) => aspects[index].is_selected);
    for (const index of [...defaults, ...indexes.filter((index) => !defaults.includes(index))].slice(0, count)) selected.add(index);
  }
  const quality = new Map(aspects.map((aspect, index) => {
    return [index, qualityBounds(aspect).initial];
  }));
  return { data, aspects, groups, selected, quality, tierIndex, preview };
}

function createDial(detail, index, onChange) {
  const aspect = detail.aspects[index];
  const { min, max, initial: base } = qualityBounds(aspect);
  const wrap = el('div', 'bp-dial');
  const ns = 'http://www.w3.org/2000/svg';
  function svgNode(tag, attrs) {
    const node = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
    return node;
  }
  const svg = svgNode('svg', { viewBox: '0 0 112 106', 'aria-hidden': 'true' });
  const point = (q) => {
    const angle = (135 + 270 * (q - min) / (max - min || 1)) * Math.PI / 180;
    return [56 + 40 * Math.cos(angle), 52 + 40 * Math.sin(angle)];
  };
  const path = (q) => {
    const [x, y] = point(min);
    const [endX, endY] = point(q);
    if (q <= min) return '';
    return 'M ' + x + ' ' + y + ' A 40 40 0 ' + (q - min > (max - min) * 2 / 3 ? 1 : 0) + ' 1 ' + endX + ' ' + endY;
  };
  const track = svgNode('path', { d: path(max), class: 'bp-dial-track' });
  const progress = svgNode('path', { class: 'bp-dial-progress' });
  const handle = svgNode('circle', { r: 6, class: 'bp-dial-handle' });
  svg.append(track, progress, handle);
  const face = el('div', 'bp-dial-face');
  const input = el('input', 'bp-dial-input');
  input.type = 'number'; input.min = String(min); input.max = String(max); input.step = '1';
  input.setAttribute('aria-label', '材料品质 ' + (aspect.name || index + 1));
  const presets = el('div', 'bp-dial-presets');
  const buttons = [];
  function refresh() {
    const value = detail.quality.get(index);
    const [x, y] = point(value);
    const color = rating(value)[2];
    wrap.style.setProperty('--bp-quality', color);
    progress.setAttribute('d', path(value));
    handle.setAttribute('cx', x); handle.setAttribute('cy', y);
    if (document.activeElement !== input) input.value = String(value);
    for (const [b, q] of buttons) b.setAttribute('aria-pressed', String(value === q));
  }
  function set(value) {
    if (!Number.isFinite(value)) return;
    detail.quality.set(index, Math.max(min, Math.min(max, Math.round(value))));
    refresh(); onChange();
  }
  for (const [label, value, title] of [['−', min, '最小值'], ['=', base, '基准值'], ['+', max, '最大值']]) {
    const b = button(label, 'bp-dial-preset', () => set(value));
    b.title = title + ' Q' + value;
    b.setAttribute('aria-label', title + ' Q' + value);
    buttons.push([b, value]); presets.append(b);
  }
  input.addEventListener('input', () => { if (input.value !== '') set(Number(input.value)); });
  input.addEventListener('blur', () => { input.value = String(detail.quality.get(index)); });
  function fromPointer(event) {
    const rect = svg.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dx = (event.clientX - rect.left) / rect.width * 112 - 56;
    const dy = (event.clientY - rect.top) / rect.height * 106 - 52;
    let angle = (Math.atan2(dy, dx) * 180 / Math.PI + 360) % 360;
    const degrees = angle >= 135 ? angle - 135 : angle <= 45 ? angle + 225 : angle < 90 ? 270 : 0;
    set(min + (max - min) * degrees / 270);
  }
  let dragging = false;
  svg.addEventListener('pointerdown', (event) => {
    dragging = true; svg.setPointerCapture(event.pointerId); fromPointer(event); event.preventDefault();
  });
  svg.addEventListener('pointermove', (event) => { if (dragging) fromPointer(event); });
  const stop = () => { dragging = false; };
  svg.addEventListener('pointerup', stop); svg.addEventListener('pointercancel', stop);
  face.append(svg, el('span', 'bp-dial-prefix', 'Q'), input);
  wrap.append(face, presets);
  refresh();
  return wrap;
}

function renderEffects(target, detail, state, uuid) {
  const effects = new Map();
  for (const index of detail.selected) {
    const aspect = detail.aspects[index];
    for (const modifier of aspect.modifiers || []) {
      const key = modifier.property_key || modifier.property_uuid || modifier.label;
      if (!key) continue;
      if (!effects.has(key)) effects.set(key, { label: modifier.label || key, changes: [], sources: [] });
      const entry = effects.get(key);
      const value = modifierAt(modifier, detail.quality.get(index));
      entry.changes.push(value);
      entry.sources.push(translate(aspect.name, state, uuid));
    }
  }
  for (const property of detail.data.summary_properties || []) {
    const key = property.property_key || property.property_uuid || property.label;
    if (key && !effects.has(key)) effects.set(key, { label: property.label || key, changes: [], sources: [] });
  }
  target.replaceChildren();
  if (!effects.size) {
    target.append(el('p', 'bp-empty', '接口未提供成品属性修正数据。'));
    return;
  }
  for (const [key, effect] of effects) {
    const row = el('div', 'bp-effect');
    const copy = el('div');
    copy.append(el('strong', '', translate(effect.label, state, uuid)));
    if (effect.sources.length) copy.append(el('div', 'bp-effect-source', '影响材料 · ' + [...new Set(effect.sources)].join('、')));
    row.append(copy);
    const values = el('div', 'bp-effect-values');
    const base = detail.preview?.baseValues?.[key];
    const format = (number) => Number(number.toFixed(2)).toLocaleString('zh-CN', { maximumFractionDigits: 2 });
    if (effect.changes.length && effect.changes.every((v) => v !== null)) {
      const percent = Number((effect.changes.reduce((sum, v) => sum + (v - 1), 0) * 100).toFixed(2));
      if (Number.isFinite(base)) {
        values.append(el('span', 'bp-effect-base', percent === 0 ? format(base) : format(base) + ' → ' + format(base * (1 + percent / 100))));
      }
      if (percent !== 0) values.append(el('strong', 'bp-effect-percent ' + (percent > 0 ? 'positive' : 'negative'),
        (percent > 0 ? '+' : '−') + Math.abs(percent) + '%'));
    } else {
      if (Number.isFinite(base)) values.append(el('span', 'bp-effect-base', format(base)));
      values.append(el('span', 'bp-effect-source', effect.changes.length ? '修正曲线未知' : '无品质修正数据'));
    }
    if (values.childElementCount) row.append(values);
    target.append(row);
  }
}

function safeLink(text, href) {
  try {
    const url = new URL(href);
    if (url.protocol !== 'https:' || url.hostname !== 'github.com'
        || !/^\/StarCitizenWiki\/scunpacked-data\/blob\/[\da-f]{40}\/blueprints\.json$/i.test(url.pathname)) return null;
    const link = el('a', 'bp-source-link', text);
    link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer';
    return link;
  } catch { return null; }
}

function renderDetail(state, item, detail, scroll = true) {
  state.currentDetail = detail;
  state.currentItem = item;
  const data = detail.data;
  const tr = (text) => translate(text, state, item.uuid);
  const shell = el('div', 'bp-query bp-detail');
  const navigation = el('div', 'bp-detail-nav');
  navigation.append(button('‹ 返回蓝图列表', 'bp-page-button', () => renderList(state)));
  const toggle = button(state.original ? '显示中文' : '查看原文', 'bp-page-button', () => {
    state.original = !state.original;
    renderDetail(state, item, detail);
  });
  toggle.setAttribute('aria-pressed', String(state.original));
  navigation.append(toggle);
  if (Array.isArray(data.tiers) && data.tiers.length > 1) {
    const tiers = el('select', 'bp-select');
    tiers.setAttribute('aria-label', '制造等级');
    data.tiers.forEach((tier, index) => {
      const option = el('option', '', '制造等级 ' + ((tier.tier_index ?? index) + 1));
      option.value = String(index); tiers.append(option);
    });
    tiers.value = String(detail.tierIndex);
    tiers.addEventListener('change', () => renderDetail(state, item, prepareDetail(data, Number(tiers.value), detail.preview)));
    navigation.append(tiers);
  }
  const head = el('header', 'bp-detail-head');
  const headCopy = el('div', 'bp-detail-copy');
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(item.outputItemUuid || '')) {
    const image = el('img', 'bp-cover');
    image.alt = item.name ? '成品图片 · ' + item.name : '蓝图成品图片';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.dataset.outputItemUuid = item.outputItemUuid.toLowerCase();
    if (detail.preview?.imageUrl) image.dataset.remoteImageUrl = detail.preview.imageUrl;
    image.addEventListener('error', () => {
      try {
        const localImage = new URL(image.src, location.href).origin === location.origin;
        if (localImage && detail.preview?.imageUrl) {
          image.dataset.remoteImageUrl = detail.preview.imageUrl;
          const remote = new URL(detail.preview.imageUrl);
          if (remote.protocol === 'https:' && remote.hostname === 'media.starcitizen.tools') {
            image.dataset.remoteTried = '1';
            image.src = remote.href;
            return;
          }
        }
      } catch {}
      image.remove(); head.classList.remove('has-cover');
    });
    head.classList.add('has-cover');
    head.append(image);
  }
  headCopy.append(el('div', 'bp-detail-kicker', 'CRAFTING BLUEPRINT'));
  headCopy.append(el('h2', 'bp-detail-title', state.original ? (item.name || item.key || item.uuid) : displayName(item, state)));
  if (!state.original && item.name && displayName(item, state) !== item.name) headCopy.append(el('div', 'bp-card-original', item.name));
  if (!item.name && !state.original) headCopy.append(el('div', 'bp-card-original', item.key || item.uuid));
  const tags = el('div', 'bp-tags');
  tags.append(el('span', 'bp-tag', tr(item.typeLabel) || '未分类'),
    el('span', item.availableByDefault ? 'bp-tag green' : 'bp-tag gold', availabilityLabel(item)));
  if (item.grade != null && item.grade !== '') tags.append(el('span', 'bp-tag muted', '等级 ' + item.grade));
  headCopy.append(tags);
  const description = state.original ? detail.preview?.descriptionEn : detail.preview?.descriptionZh
    || detail.preview?.descriptionEn;
  if (description) {
    const details = el('details', 'bp-description');
    details.append(el('summary', '', '物品介绍'), el('p', '', description.replaceAll('\\n', '\n')));
    headCopy.append(details);
  }
  head.append(headCopy);
  shell.append(navigation, head);

  const materials = el('section', 'bp-section');
  materials.append(el('h3', 'bp-section-title', '制造所需材料'));
  const meta = el('div', 'bp-meta');
  const seconds = data.tiers?.[detail.tierIndex]?.craft_time_seconds ?? data.craft_time_seconds ?? item.craftSeconds;
  const duration = Number.isFinite(seconds) ? Math.floor(seconds / 60) + ' 分 ' + seconds % 60 + ' 秒' : '未知';
  meta.append(el('span', '', '制造时间 · ' + duration), el('span', '', '投入材料 · ' + (data.ingredient_count ?? item.ingredientCount ?? '未知') + ' 种'));
  const summary = el('div', 'bp-quality-summary');
  const slots = el('div', 'bp-material-grid');
  const effects = el('div', 'bp-effect-list');
  const resultSection = el('section', 'bp-results');
  resultSection.append(el('h3', 'bp-section-title', '成品属性影响'), effects);
  function updateResults() {
    const values = [...detail.selected].map((index) => detail.quality.get(index));
    if (values.length) {
      const score = Math.round(values.reduce((a, b) => a + b, 0) / values.length);
      const [, label, color] = rating(score);
      summary.style.setProperty('--bp-quality', color);
      summary.textContent = '综合品质（' + score + '）' + label;
    } else summary.textContent = '综合品质未知';
    renderEffects(effects, detail, state, item.uuid);
  }
  function renderMaterials() {
    slots.replaceChildren();
    for (const group of detail.groups) {
      const indexes = (group.aspect_indexes || []).filter((index) => detail.aspects[index]);
      const count = Math.max(1, Number(group.required_count) || 1);
      const choice = indexes.length > count;
      const groupNode = el('div', 'bp-material-group');
      if (choice) {
        groupNode.append(el('div', 'bp-group-title', tr(group.display_name || group.name) + ' · 选择 ' + count + ' 项'));
        const options = el('div', 'bp-options');
        for (const index of indexes) {
          const label = el('label', 'bp-check');
          const input = el('input');
          input.type = count === 1 ? 'radio' : 'checkbox';
          if (count === 1) input.name = 'bp-choice-' + group.key;
          input.checked = detail.selected.has(index);
          const selectedCount = indexes.filter((i) => detail.selected.has(i)).length;
          input.disabled = count > 1 && !input.checked && selectedCount >= count;
          input.addEventListener('change', () => {
            if (count === 1) for (const i of indexes) detail.selected.delete(i);
            if (input.checked) detail.selected.add(index);
            else detail.selected.delete(index);
            renderMaterials(); updateResults();
          });
          label.append(input, document.createTextNode(tr(detail.aspects[index].input?.name || detail.aspects[index].name)));
          options.append(label);
        }
        groupNode.append(options);
      }
      const cards = el('div', 'bp-material-grid');
      for (const index of indexes.filter((i) => detail.selected.has(i))) {
        const aspect = detail.aspects[index];
        const input = aspect.input || {};
        const card = el('article', 'bp-material');
        const copy = el('div', 'bp-material-copy');
        copy.append(el('strong', 'bp-material-name', tr(input.name) || '未知材料'));
        copy.append(el('div', 'bp-material-meta', [tr(aspect.name), input.kind === 'resource' ? '资源' : input.kind === 'item' ? '物品' : '', quantity(input)].filter(Boolean).join(' · ')));
        for (const modifier of aspect.modifiers || []) {
          const range = modifier.modifier_range;
          const rangeText = Number.isFinite(range?.at_min_quality) && Number.isFinite(range?.at_max_quality)
            ? ' · ' + Number((range.at_min_quality * 100).toFixed(1)) + '%–' + Number((range.at_max_quality * 100).toFixed(1)) + '%' : '';
          copy.append(el('div', 'bp-material-effect', tr(modifier.label || modifier.property_key) + rangeText));
        }
        if (Number.isFinite(input.min_quality)) copy.append(el('div', 'bp-material-meta', '最低品质 · ' + input.min_quality));
        card.append(copy, createDial(detail, index, updateResults));
        cards.append(card);
      }
      if (cards.childElementCount) groupNode.append(cards);
      if (groupNode.childElementCount) slots.append(groupNode);
    }
    if (!slots.childElementCount) slots.append(el('p', 'bp-empty', '接口未提供制造材料。'));
  }
  renderMaterials();
  materials.append(meta, summary, slots, resultSection);
  if (detail.aspects.length) materials.append(el('p', 'bp-note', '属性百分比按各材料修正相加估算，接口未提供的成品基础数值不作推算。'));
  updateResults();
  shell.append(materials);

  const dismantle = el('section', 'bp-section');
  dismantle.append(el('h3', 'bp-section-title', '拆解返还'));
  const dismantleMeta = el('div', 'bp-meta');
  const secondsBack = data.dismantle?.time_seconds;
  const efficiency = data.dismantle?.efficiency;
  dismantleMeta.append(el('span', '', '拆解时间 · ' + (Number.isFinite(secondsBack) ? secondsBack + ' 秒' : '未知')),
    el('span', '', '返还效率 · ' + (Number.isFinite(efficiency) ? Math.round(efficiency * 100) + '%' : '未知')));
  dismantle.append(dismantleMeta);
  const returns = data.dismantle_returns || [];
  if (!returns.length) dismantle.append(el('p', 'bp-empty', '接口未提供返还材料。'));
  for (const entry of returns) {
    const row = el('div', 'bp-row');
    row.append(el('strong', '', tr(entry.name) || '未知材料'), el('span', '', quantity(entry)));
    dismantle.append(row);
  }
  shell.append(dismantle);

  const missions = el('section', 'bp-section');
  missions.append(el('h3', 'bp-section-title', '蓝图解锁任务'));
  const list = data.unlocking_missions || [];
  if (!list.length) missions.append(el('p', 'bp-empty', '接口未提供关联任务。'));
  for (const mission of list) {
    const row = el('div', 'bp-row');
    const copy = el('div');
    copy.append(el('strong', '', translateMissionTitle(mission, state, item.uuid) || '未知任务'));
    if (mission.reward_scope) copy.append(el('div', 'bp-effect-source', tr(mission.reward_scope)));
    if (mission.web_url) {
      const link = safeLink('任务资料 ↗', mission.web_url);
      if (link) copy.append(link);
    }
    row.append(copy, el('span', '', Number.isFinite(mission.chance) ? '解锁概率 ' + Number((mission.chance * 100).toFixed(2)) + '%' : '概率未知'));
    missions.append(row);
  }
  shell.append(missions);
  const footer = el('footer', 'bp-detail-footer');
  const sourceLink = safeLink('SCUnpacked 蓝图原始数据 ↗', data.link || data.web_url);
  if (sourceLink) footer.append(sourceLink);
  shell.append(footer);
  state.root.replaceChildren(shell);
  void mountBlueprintImages(shell);
  if (scroll) shell.scrollIntoView({ block: 'start' });
}

function previewPendingDetail(state, item) {
  const shell = el('div', 'bp-query bp-detail');
  const nav = el('div', 'bp-detail-nav');
  nav.append(button('‹ 返回蓝图列表', 'bp-page-button', () => {
    state.detailController?.abort();
    state.detailLoader?.cancel();
    state.detailLoader = null;
    renderList(state);
  }));
  const head = el('header', 'bp-detail-head');
  head.append(el('div', 'bp-detail-kicker', 'CRAFTING BLUEPRINT'),
    el('h2', 'bp-detail-title', displayName(item, state)));
  const section = el('section', 'bp-section');
  section.append(el('h3', 'bp-section-title', '制造所需材料'));
  for (const name of item.materials || []) {
    const row = el('div', 'bp-row', translate(name, state, item.uuid));
    row.dataset.blueprintTerm = name;
    section.append(row);
  }
  const loader = makeBlueprintLoader('正在读取蓝图数据', '正在准备制造材料与属性…', true);
  loader.element.classList.add('bp-detail-loader');
  shell._missionLoader = loader;
  shell.append(nav, head, section, loader.element);
  return shell;
}

async function openDetail(state, item) {
  state.view = 'detail';
  state.original = false;
  state.currentItem = item;
  state.currentDetail = null;
  state.detailController?.abort();
  state.detailLoader?.cancel();
  const controller = new AbortController();
  state.detailController = controller;
  const pending = previewPendingDetail(state, item);
  state.detailLoader = pending._missionLoader;
  try {
    const cacheKey = 'detail:v3:' + item.uuid.toLowerCase();
    let record = state.details.get(item.uuid);
    if (!isFreshBlueprintRecord(record)) record = await readBlueprintCache(cacheKey);
    if (!stillOpen(state) || controller.signal.aborted || state.view !== 'detail') return;
    if (record?.value?.data?.uuid?.toLowerCase() !== item.uuid.toLowerCase()) {
      state.root.replaceChildren(pending);
      const showNetworkLoader = () => {
        if (!pending.isConnected) return;
        pending._missionLoader?.update('正在读取蓝图数据', '正在从静态快照整理制造材料与属性…');
      };
      const imageIndex = await getBlueprintImageIndex(showNetworkLoader).catch(() => ({}));
      const payload = await loadBlueprintDetail(item.uuid, {
        signal: controller.signal,
        sourceSha: state.catalog?.sourceSha || state.firstPage?.sourceSha || '',
        detailPage: getDetailPage(state, item),
        gameVersion: item.version || '',
        unlockingMissions: item.unlockingMissions || [],
        localImageAvailable: Boolean(imageIndex[String(item.outputItemUuid || '').toLowerCase()]),
        onNetwork: showNetworkLoader,
      });
      record = await writeBlueprintCache(cacheKey, { data: payload.data, preview: payload.item_preview || null });
      await pending._missionLoader?.finish(controller.signal);
    } else {
      pending._missionLoader?.cancel();
    }
    state.details.set(item.uuid, record);
    if (!stillOpen(state) || controller.signal.aborted || state.view !== 'detail') return;
    state.detailLoader = null;
    const saved = record.value;
    renderDetail(state, item, prepareDetail(saved.data, 0, saved.preview));
  } catch (error) {
    if (!stillOpen(state) || controller.signal.aborted) return;
    pending._missionLoader?.cancel();
    state.detailLoader = null;
    pending.replaceChildren(button('‹ 返回蓝图列表', 'bp-page-button', () => renderList(state)),
      el('div', 'bp-empty', readableErrorMessage(error, '蓝图详情暂时无法载入，请检查连接后重试。')),
      button('重试', 'bp-page-button', () => openDetail(state, item)));
    state.root.replaceChildren(pending);
  }
}

export function cancelBlueprintTool() {
  activeTool?.detailController?.abort();
  activeTool?.detailLoader?.cancel();
  activeTool?.listLoader?.cancel();
  activeTool?.initialLoader?.cancel();
  activeTool = null;
}

export async function openBlueprintTool(container) {
  cancelBlueprintTool();
  ensureStyles(); showModalWidth();
  const root = el('div', 'bp-query-root');
  const state = { root, query: '', category: '', type: '', available: false, page: 1, original: false,
    details: new Map() };
  activeTool = state;
  container.replaceChildren(root);
  root.append(el('p', 'bp-note', '蓝图目录准备中…'));
  // 共用预译与术语在后台读取，目录和详情无需等待它们完成。
  const glossaryTask = loadTermIndexes().then((glossary) => {
    state.glossary = glossary;
    refreshLocalizedState(state);
  }).catch(() => {});
  const bundleTask = loadMissionTranslationBundle().then((bundle) => {
    state.bundle = bundle;
    refreshLocalizedState(state);
  }).catch(() => {});
  void Promise.allSettled([glossaryTask, bundleTask]).then(() => refreshLocalizedState(state));
  let initialLoader = null;
  try {
    let loadingShown = false;
    const showInitialLoader = () => {
      if (loadingShown || !stillOpen(state)) return;
      loadingShown = true;
      initialLoader = makeBlueprintLoader('正在读取蓝图目录', '正在从本站静态快照读取第一页数据…', true);
      state.initialLoader = initialLoader;
      root.replaceChildren(initialLoader.element);
    };
    const firstPage = await loadBlueprintPage(1, getCatalog, showInitialLoader);
    if (!stillOpen(state)) return;
    if (initialLoader) await initialLoader.finish();
    state.initialLoader = null;
    if (!stillOpen(state)) return;
    state.firstPage = firstPage;
    renderList(state);
  } catch (error) {
    if (!stillOpen(state)) return;
    initialLoader?.cancel();
    state.initialLoader = null;
    root.replaceChildren(el('div', 'bp-empty', readableErrorMessage(error, '蓝图目录暂时无法载入')),
      button('重试', 'bp-page-button', () => openBlueprintTool(container)));
  }
}
