import { createMissionLoader } from './任务查询.js?v=mission-query-51';
import { readItemCache, writeItemCache } from './物品本地缓存.js?v=1';

const DATA_BASE = '/脚本/数据/静态快照/v1/物品';
const STYLE_ID = 'item-query-stylesheet';
const PAGE_LIMIT = 60;
const CATEGORIES = [
  { id: 'all', label: '全部分类' },
  { id: 'armor', label: '防具' },
  { id: 'ship', label: '船舶设备' },
  { id: 'weapons', label: '工具与武器' },
  { id: 'clothing', label: '服饰' },
  { id: 'other', label: '物品与杂物' },
];
const CATEGORY_MARKS = { armor: '盾', ship: '◇', weapons: '⌁', clothing: '衣', other: '·' };
const CLASSIFIED_OTHER_TYPES = new Set([
  'Cargo', 'Container', 'InventoryContainer', 'Paints', 'Food', 'Drink', 'Bottle',
  'Flair_Surface', 'Flair_Wall', 'Flair_Floor', 'Flair_Cockpit', 'Display',
  'RemovableChip', 'Module', 'MobiGlas', 'Gadget', 'AttachedPart', 'Elevator',
  'Currency', 'Crafter', 'Usable', 'Misc',
]);
const OTHER_FILTER_GROUPS = [
  { id: 'other-goods', label: '货物、涂装与设备', filters: [
    { id: 'cargo', label: '货物与货箱', matches: (item) => ['Cargo', 'Container', 'InventoryContainer'].includes(item.type) },
    { id: 'paints', label: '涂装', matches: (item) => item.type === 'Paints' },
    { id: 'supplies', label: '食品与饮料', matches: (item) => ['Food', 'Drink', 'Bottle'].includes(item.type) },
    { id: 'decor', label: '装饰与展示', matches: (item) => ['Flair_Surface', 'Flair_Wall', 'Flair_Floor', 'Flair_Cockpit', 'Display'].includes(item.type) },
    { id: 'devices', label: '设备与模块', matches: (item) => ['RemovableChip', 'Module', 'MobiGlas', 'Gadget', 'AttachedPart', 'Elevator', 'Currency', 'Crafter'].includes(item.type) },
  ] },
  { id: 'other-usable', label: '可用物品', filters: [
    { id: 'usable-furniture', label: '家具与座椅', matches: (item) => item.type === 'Usable' && !/medical bed|hospital bed/i.test(`${item.name} ${item.className}`) && /seat|chair|bed|stool|bench|couch|sofa|table|nightstand|armchair|bunk/i.test(`${item.name} ${item.className}`) },
    { id: 'usable-medical', label: '医疗床', matches: (item) => item.type === 'Usable' && /medical bed|hospital bed/i.test(`${item.name} ${item.className}`) },
    { id: 'usable-racks', label: '武器架', matches: (item) => item.type === 'Usable' && /weapon rack/i.test(`${item.name} ${item.className}`) },
    { id: 'usable-controls', label: '控制与显示', matches: (item) => item.type === 'Usable' && /screen|console|door control|ramp control/i.test(item.name) },
    { id: 'usable-display', label: '摆件与互动', matches: (item) => item.type === 'Usable' && /statue|display|model|flag|banner|vending|ride|plush|trophy|vase|plant pot|specimen tank|bust|drill head|playerdeco_/i.test(`${item.name} ${item.className}`) },
    { id: 'usable-misc', label: '其他可用物品', matches: (item) => item.type === 'Usable' && item.subType !== 'Cargo' },
  ] },
  { id: 'other-misc', label: '杂物', filters: [
    { id: 'misc-resources', label: '资源与可采集', matches: (item) => item.type === 'Misc' && ['Harvestable', 'Mineable'].includes(item.subType) },
    { id: 'misc-personal', label: '个人物品', matches: (item) => item.type === 'Misc' && item.subType === 'Personal' },
    { id: 'misc-tools', label: '工具与实用', matches: (item) => item.type === 'Misc' && ['Utility', 'Gadget'].includes(item.subType) },
    { id: 'misc-decor', label: '装饰与收藏', matches: (item) => item.type === 'Misc' && (item.subType.startsWith('Flair_') || item.subType === 'Trophy') },
    { id: 'misc-consumables', label: '消耗与任务', matches: (item) => item.type === 'Misc' && ['Magazine', 'Consumable', 'Weapon', 'Fuse', 'Mission'].includes(item.subType) },
    { id: 'misc-literature', label: '书籍与资料', matches: (item) => item.type === 'Misc' && !item.subType && /literature|book|datapad|document/i.test(`${item.name} ${item.className}`) },
    { id: 'misc-daily', label: '日常杂项', matches: (item) => item.type === 'Misc' || (item.category === 'other' && !CLASSIFIED_OTHER_TYPES.has(item.type)) },
  ] },
];
const OTHER_SUBCATEGORIES = OTHER_FILTER_GROUPS.flatMap((group) => group.filters);
const DIRECT_CATEGORIES = CATEGORIES.filter(({ id }) => !['all', 'other'].includes(id));
const PARENT_CATEGORIES = [
  ...DIRECT_CATEGORIES,
  ...OTHER_FILTER_GROUPS.map(({ id, label }) => ({ id, label })),
];
let activeState = null;

function addStylesheet() {
  if (document.getElementById(STYLE_ID)) return;
  const link = document.createElement('link');
  link.id = STYLE_ID;
  link.rel = 'stylesheet';
  link.href = '/样式/物品查询.css?v=item-catalog-7';
  document.head.append(link);
}

function node(tag, className = '', content = '') {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (content !== undefined && content !== null) element.textContent = String(content);
  return element;
}

function makeButton(label, className, action) {
  const button = node('button', className, label);
  button.type = 'button';
  button.addEventListener('click', action);
  return button;
}

function setStatus(state, message, tone = '') {
  if (!state.status?.isConnected) return;
  state.status.textContent = message;
  state.status.dataset.tone = tone;
}

function validManifest(data) {
  return data?.schemaVersion === 1 && /^[\da-f]{40}$/i.test(data.sourceSha || '')
    && Number.isInteger(data.total) && data.total > 0
    && data.categories && CATEGORIES.slice(1).every(({ id }) => Number.isInteger(data.categories[id]?.total));
}

function validIndex(data, manifest) {
  return data?.schemaVersion === 1 && data.sourceSha === manifest.sourceSha
    && data.total === manifest.total && Array.isArray(data.items) && data.items.length === data.total
    && data.items.every((item) => typeof item?.id === 'string' && typeof item?.name === 'string'
      && CATEGORIES.slice(1).some(({ id }) => item.category === id));
}

function validDetailPage(data, item, manifest) {
  return data?.schemaVersion === 1 && data.sourceSha === manifest.sourceSha
    && data.category === item.category && data.page === item.detailPage
    && Array.isArray(data.items) && data.items.some((entry) => entry.id === item.id);
}

async function fetchJson(url, signal, cache = 'default') {
  const response = await fetch(url, { signal, cache });
  if (!response.ok) throw new Error(`静态数据读取失败（HTTP ${response.status}）`);
  return response.json();
}

async function loadManifest(state) {
  let cached = null;
  try { cached = await readItemCache('manifest:v1'); } catch {}
  try {
    const latest = await fetchJson(DATA_BASE + '/latest.json?v=item-catalog-1', state.controller.signal, 'no-store');
    if (!validManifest(latest)) throw new Error('物品目录索引格式不正确');
    await writeItemCache('manifest:v1', latest);
    return latest;
  } catch (error) {
    if (validManifest(cached)) return cached;
    throw error;
  }
}

async function loadIndex(state, manifest) {
  const cacheVersion = manifest.contentVersion || manifest.sourceSha;
  const cacheKey = `index:${cacheVersion}`;
  const cached = await readItemCache(cacheKey);
  if (validIndex(cached, manifest)) return cached;
  const index = await fetchJson(`${DATA_BASE}/index.json?v=${encodeURIComponent(cacheVersion)}`, state.controller.signal);
  if (!validIndex(index, manifest)) throw new Error('物品目录内容与索引版本不匹配');
  await writeItemCache(cacheKey, index);
  return index;
}

async function loadDetailPage(state, item) {
  const cacheVersion = state.manifest.contentVersion || state.manifest.sourceSha;
  const cacheKey = `detail:${cacheVersion}:${item.category}:${item.detailPage}`;
  const cached = await readItemCache(cacheKey);
  if (validDetailPage(cached, item, state.manifest)) return cached;
  const url = `${DATA_BASE}/details/${encodeURIComponent(item.category)}/page-${item.detailPage}.json?v=${encodeURIComponent(cacheVersion)}`;
  const page = await fetchJson(url, state.detailController.signal);
  if (!validDetailPage(page, item, state.manifest)) throw new Error('该物品详情暂时无法读取');
  await writeItemCache(cacheKey, page);
  return page;
}

function normalSearch(value) {
  return String(value || '').normalize('NFKC').toLocaleLowerCase('zh-CN').replace(/[\s\p{P}\p{S}]+/gu, ' ').trim();
}

function categoryLabel(id) {
  return CATEGORIES.find((category) => category.id === id)?.label || '杂物';
}

function otherSubcategoryId(item) {
  const matched = OTHER_SUBCATEGORIES.find((subcategory) => subcategory.matches(item));
  if (matched) return matched.id;
  return item.type === 'Usable' ? 'usable-misc' : 'misc-daily';
}

function displayCategoryLabel(item) {
  if (item.category !== 'other') return categoryLabel(item.category);
  return OTHER_SUBCATEGORIES.find((subcategory) => subcategory.id === otherSubcategoryId(item))?.label || '日常杂项';
}

function formatNumber(value, digits = 3) {
  const number = Number(value);
  return Number.isFinite(number) ? new Intl.NumberFormat('zh-CN', { maximumFractionDigits: digits }).format(number) : '';
}

function fillSelect(select, rows, label) {
  select.replaceChildren(new Option(label, ''));
  for (const [value, title] of rows) select.add(new Option(title, value));
}

function makeSearchText(item) {
  return normalSearch([
    item.nameZh, item.name, item.className, item.categoryLabel,
    item.typeZh, item.type, item.subTypeZh, item.subType,
    item.manufacturerZh, item.manufacturer, item.manufacturerCode,
  ].filter(Boolean).join(' '));
}

function buildSearchEntries(items) {
  return items.map((item) => ({ ...item, categoryLabel: displayCategoryLabel(item), searchText: makeSearchText(item) }));
}

function matchesFilter(item, state, query) {
  return matchesParentCategory(item, state.category)
    && matchesSubcategory(item, state.subcategory)
    && (!state.manufacturerFilter || item.manufacturer === state.manufacturerFilter)
    && (!state.sizeFilter || String(item.size ?? '') === state.sizeFilter)
    && (!query || item.searchText.includes(query));
}

function matchesParentCategory(item, categoryId) {
  if (!categoryId) return true;
  if (DIRECT_CATEGORIES.some(({ id }) => id === categoryId)) return item.category === categoryId;
  const group = OTHER_FILTER_GROUPS.find(({ id }) => id === categoryId);
  return Boolean(group && item.category === 'other'
    && group.filters.some(({ id }) => id === otherSubcategoryId(item)));
}

function matchesSubcategory(item, value) {
  if (!value) return true;
  if (value.startsWith('type:')) return item.type === value.slice(5);
  if (value.startsWith('other:')) return item.category === 'other' && otherSubcategoryId(item) === value.slice(6);
  return false;
}

function createImage(item, className, alt) {
  if (!item.image) return node('span', `${className} item-image-fallback`, CATEGORY_MARKS[item.category] || '·');
  const image = document.createElement('img');
  image.className = className;
  image.src = item.image;
  image.alt = alt;
  image.loading = 'lazy';
  image.decoding = 'async';
  image.addEventListener('error', () => {
    image.replaceWith(node('span', `${className} item-image-fallback`, CATEGORY_MARKS[item.category] || '·'));
  }, { once: true });
  return image;
}

function setSelectedRow(state) {
  for (const row of state.list.querySelectorAll('[data-item-id]')) {
    const selected = row.dataset.itemId === state.selectedId;
    row.setAttribute('aria-pressed', String(selected));
  }
}

function renderList(state, reset = true) {
  const query = normalSearch(state.search.value);
  state.filtered = state.entries.filter((item) => matchesFilter(item, state, query));
  if (reset) state.visibleCount = PAGE_LIMIT;
  state.list.replaceChildren();
  state.filtered.slice(0, state.visibleCount).forEach((item) => {
    const row = makeButton('', 'item-result', () => { void selectItem(state, item); });
    row.dataset.itemId = item.id;
    row.setAttribute('aria-pressed', String(item.id === state.selectedId));
    row.append(createImage(item, 'item-result-image', item.nameZh || item.name));
    const copy = node('span', 'item-result-copy');
    copy.append(node('strong', 'item-result-name', item.nameZh || item.name));
    if (item.nameZh && item.nameZh !== item.name) copy.append(node('span', 'item-result-original', item.name));
    const tags = node('span', 'item-result-tags');
    if (item.typeZh) tags.append(node('span', 'item-chip', item.typeZh));
    if (item.size) tags.append(node('span', 'item-chip subtle', `S${item.size}`));
    if (item.manufacturerZh || item.manufacturer) tags.append(node('span', 'item-chip subtle', item.manufacturerZh || item.manufacturer));
    if (Number(item.sourceRecordCount) > 1) {
      const merged = node('span', 'item-chip merged', `合并 ×${item.sourceRecordCount}`);
      merged.title = '这些上游记录的页面展示信息完全相同';
      tags.append(merged);
      row.title = merged.title;
    }
    copy.append(tags);
    row.append(copy, node('span', 'item-result-arrow', '›'));
    state.list.append(row);
  });
  if (!state.filtered.length) state.list.append(node('div', 'item-empty', '没有找到符合条件的物品。试试清除部分筛选条件。'));
  if (state.filtered.length > state.visibleCount) {
    state.list.append(makeButton(`继续显示 ${Math.min(PAGE_LIMIT, state.filtered.length - state.visibleCount)} 件`, 'item-more', () => {
      state.visibleCount += PAGE_LIMIT;
      renderList(state, false);
    }));
  }
  state.count.textContent = query || state.category || state.subcategory || state.manufacturerFilter || state.sizeFilter
    ? `符合条件 ${state.filtered.length.toLocaleString()} 件 · 已显示 ${Math.min(state.visibleCount, state.filtered.length).toLocaleString()} 件`
    : `共 ${state.filtered.length.toLocaleString()} 件 · 已显示 ${Math.min(state.visibleCount, state.filtered.length).toLocaleString()} 件`;
}

function countedLabel(label, count) {
  return `${label} · ${Number(count || 0).toLocaleString()}`;
}

function fillCategoryOptions(state) {
  const select = state.categorySelect;
  select.replaceChildren(new Option(countedLabel('全部分类', state.entries.length), ''));
  for (const category of PARENT_CATEGORIES) {
    const count = OTHER_FILTER_GROUPS.some(({ id }) => id === category.id)
      ? state.entries.filter((item) => matchesParentCategory(item, category.id)).length
      : Number(state.manifest.categories[category.id]?.total) || 0;
    select.add(new Option(countedLabel(category.label, count), category.id));
  }
  select.value = state.category;
}

function addTypeOptions(select, items) {
  const types = new Map();
  for (const item of items) {
    if (!item.type) continue;
    const row = types.get(item.type) || { label: item.typeZh || item.type, count: 0 };
    row.count += 1;
    if (!row.label || row.label === item.type) row.label = item.typeZh || item.type;
    types.set(item.type, row);
  }
  const rows = [...types].sort((a, b) => a[1].label.localeCompare(b[1].label, 'zh-CN') || a[0].localeCompare(b[0]));
  for (const [value, row] of rows) {
    select.add(new Option(countedLabel(row.label, row.count), `type:${value}`));
  }
}

function addOtherSubcategoryOptions(select, items, groups = OTHER_FILTER_GROUPS) {
  for (const group of groups) {
    const optionGroup = document.createElement('optgroup');
    optionGroup.label = group.label;
    let added = false;
    for (const subcategory of group.filters) {
      const count = items.filter((item) => item.category === 'other'
        && otherSubcategoryId(item) === subcategory.id).length;
      if (!count) continue;
      optionGroup.append(new Option(countedLabel(subcategory.label, count), `other:${subcategory.id}`));
      added = true;
    }
    if (added) select.append(optionGroup);
  }
}

function fillSubcategoryOptions(state) {
  const select = state.subcategorySelect;
  const selected = state.subcategory;
  select.replaceChildren(new Option('全部类型', ''));
  const group = OTHER_FILTER_GROUPS.find(({ id }) => id === state.category);
  const source = state.entries.filter((item) => matchesParentCategory(item, state.category));
  if (group) addOtherSubcategoryOptions(select, source, [group]);
  else {
    addTypeOptions(select, source);
    if (!state.category) addOtherSubcategoryOptions(select, source);
  }
  if ([...select.options].some((option) => option.value === selected)) select.value = selected;
  else state.subcategory = '';
}

function renderSpecProperties(item) {
  const properties = Array.isArray(item.properties) ? item.properties : [];
  if (!properties.length) return null;
  const section = node('section', 'item-detail-section');
  section.append(node('h3', 'item-section-title', '物品参数'));
  const groups = new Map();
  for (const property of properties) {
    if (!groups.has(property.group)) groups.set(property.group, []);
    groups.get(property.group).push(property);
  }
  const grid = node('div', 'item-property-groups');
  for (const [groupName, entries] of groups) {
    const group = node('div', 'item-property-group');
    if (groups.size > 1) group.append(node('h4', 'item-property-group-title', groupName));
    const list = node('dl', 'item-property-list');
    for (const entry of entries) {
      const row = node('div', 'item-property-row');
      const term = node('dt', '', entry.label || entry.key);
      const displayValue = entry.valueZh || entry.value;
      const value = node('dd', '', typeof displayValue === 'boolean' ? (displayValue ? '是' : '否') : String(displayValue));
      if (entry.unit) value.append(document.createTextNode(` ${entry.unit}`));
      row.append(term, value);
      list.append(row);
    }
    group.append(list);
    grid.append(group);
  }
  section.append(grid);
  return section;
}

function addMeta(meta, label, value) {
  if (value === null || value === undefined || value === '') return;
  const card = node('div', 'item-meta-card');
  card.append(node('span', 'item-meta-label', label), node('strong', 'item-meta-value', value));
  meta.append(card);
}

function renderDetail(state, item) {
  const detail = node('article', `item-detail-card category-${item.category}`);
  const head = node('header', `item-detail-head${item.image ? ' has-image' : ''}`);
  head.append(createImage(item, 'item-detail-image', item.nameZh || item.name));
  const title = node('div', 'item-detail-title-wrap');
  title.append(node('div', 'item-detail-kicker', displayCategoryLabel(item)));
  title.append(node('h2', 'item-detail-title', item.nameZh || item.name));
  if (item.nameZh && item.nameZh !== item.name) title.append(node('p', 'item-detail-original', item.name));
  const typeRow = node('div', 'item-detail-badges');
  if (item.typeZh) typeRow.append(node('span', 'item-chip', item.typeZh));
  if (item.subTypeZh || item.subType) typeRow.append(node('span', 'item-chip subtle', item.subTypeZh || item.subType));
  title.append(typeRow);
  head.append(title);
  detail.append(head);

  const metaSection = node('section', 'item-detail-section');
  metaSection.append(node('h3', 'item-section-title', '基本信息'));
  const meta = node('div', 'item-meta-grid');
  addMeta(meta, '制造商', item.manufacturerZh || item.manufacturer);
  addMeta(meta, '制造商代码', item.manufacturerCode);
  addMeta(meta, '尺寸', item.size ? `S${item.size}` : '');
  addMeta(meta, '等级', item.grade);
  addMeta(meta, '质量', item.mass !== null ? `${formatNumber(item.mass)} kg` : '');
  addMeta(meta, '宽 × 高 × 长', item.dimensions
    ? [item.dimensions.width, item.dimensions.height, item.dimensions.length]
      .map((value) => value === null ? '—' : `${formatNumber(value)} m`).join(' × ')
    : '');
  addMeta(meta, '仓储占用', item.occupancyScu !== null ? `${formatNumber(item.occupancyScu, 6)} SCU` : '');
  addMeta(meta, '合并的同规格记录', Number(item.sourceRecordCount) > 1 ? `${item.sourceRecordCount} 条` : '');
  if (!meta.childElementCount) meta.append(node('p', 'item-no-data', '该物品没有更多基础参数。'));
  metaSection.append(meta);
  detail.append(metaSection);

  const specs = renderSpecProperties(item);
  if (specs) detail.append(specs);
  if (item.descriptionZh || item.description) {
    const description = node('section', 'item-detail-section');
    description.append(node('h3', 'item-section-title', '游戏内说明'));
      description.append(node('p', 'item-description', item.descriptionZh || item.description));
    if (item.description && item.descriptionZh && item.descriptionZh !== item.description) {
      const original = node('details', 'item-description-original');
      original.append(node('summary', '', '查看英文原文'));
      original.append(node('p', 'item-description', item.description));
      description.append(original);
    }
    detail.append(description);
  }

  state.detail.replaceChildren(detail);
}

async function selectItem(state, summary) {
  if (!state.active || !summary) return;
  state.detailController?.abort();
  state.detailController = new AbortController();
  state.selectedId = summary.id;
  setSelectedRow(state);
  state.detail.replaceChildren(node('div', 'item-detail-wait', '正在读取物品详细数据…'));
  try {
    const page = await loadDetailPage(state, summary);
    if (!state.active || state.selectedId !== summary.id) return;
    const item = page.items.find((entry) => entry.id === summary.id);
    if (!item) throw new Error('该物品详情在当前数据页中不存在');
    renderDetail(state, item);
  } catch (error) {
    if (!state.active || state.detailController.signal.aborted) return;
    const message = node('div', 'item-empty', error?.message || '物品详情暂时无法读取。');
    message.append(makeButton('重试', 'item-retry', () => { void selectItem(state, summary); }));
    state.detail.replaceChildren(message);
  }
}

function createFilterBar(state, parent) {
  const filters = node('div', 'item-filters');
  const maker = document.createElement('select');
  maker.className = 'item-select';
  maker.setAttribute('aria-label', '按制造商筛选');
  const size = document.createElement('select');
  size.className = 'item-select item-size-select';
  size.setAttribute('aria-label', '按尺寸筛选');
  state.makerSelect = maker;
  state.sizeSelect = size;
  filters.append(maker, size, makeButton('清除筛选', 'item-clear-filters', () => {
    state.category = '';
    state.subcategory = '';
    state.manufacturerFilter = '';
    state.sizeFilter = '';
    state.categorySelect.value = '';
    fillSubcategoryOptions(state);
    maker.value = size.value = '';
    populateFilters(state);
    renderList(state);
  }));
  parent.append(filters);
  maker.addEventListener('change', () => { state.manufacturerFilter = maker.value; renderList(state); });
  size.addEventListener('change', () => { state.sizeFilter = size.value; renderList(state); });
}

function populateFilters(state) {
  const makers = new Map();
  const sizes = new Set();
  const source = state.entries.filter((item) => matchesParentCategory(item, state.category)
    && matchesSubcategory(item, state.subcategory));
  for (const item of source) {
    const maker = item.manufacturer;
    if (maker) makers.set(maker, item.manufacturerZh || maker);
    if (item.size) sizes.add(item.size);
  }
  const sortRows = (rows) => [...rows].sort((a, b) => a[1].localeCompare(b[1], 'zh-CN') || a[0].localeCompare(b[0]));
  const previousMaker = state.manufacturerFilter;
  const previousSize = state.sizeFilter;
  fillSelect(state.makerSelect, sortRows(makers), '全部制造商');
  fillSelect(state.sizeSelect, [...sizes].sort((a, b) => a - b).map((value) => [String(value), `S${value}`]), '全部尺寸');
  state.manufacturerFilter = [...state.makerSelect.options].some((option) => option.value === previousMaker) ? previousMaker : '';
  state.sizeFilter = [...state.sizeSelect.options].some((option) => option.value === previousSize) ? previousSize : '';
  state.makerSelect.value = state.manufacturerFilter;
  state.sizeSelect.value = state.sizeFilter;
}

function buildInterface(state) {
  const root = node('div', 'item-query');
  const intro = node('header', 'item-query-header');
  const copy = node('div', 'item-query-heading');
  copy.append(node('span', 'item-query-eyebrow', 'STAR CITIZEN ITEM DATABASE'));
  copy.append(node('h2', '', '物品查询'));
  copy.append(node('p', '', '搜索防具、舰船设备、工具与武器、服饰，以及货物、涂装、可用物品和杂物。'));
  const summary = node('div', 'item-query-summary');
  summary.append(node('strong', '', state.manifest.total.toLocaleString()), node('span', '', '件物品'));
  intro.append(copy, summary);

  const searchRow = node('div', 'item-search-row');
  const searchIcon = node('span', 'item-search-icon', '⌕');
  const search = document.createElement('input');
  search.className = 'item-search-input';
  search.type = 'search';
  search.maxLength = 100;
  search.autocomplete = 'off';
  search.placeholder = '搜索中文名、英文名、制造商或物品类型';
  search.setAttribute('aria-label', '搜索物品');
  state.search = search;
  const clearSearch = makeButton('×', 'item-search-clear', () => {
    search.value = '';
    search.focus();
    renderList(state);
  });
  clearSearch.setAttribute('aria-label', '清除搜索');
  const categorySelect = document.createElement('select');
  categorySelect.className = 'item-classification-select item-parent-select';
  categorySelect.setAttribute('aria-label', '物品父级分类');
  state.categorySelect = categorySelect;
  const subcategorySelect = document.createElement('select');
  subcategorySelect.className = 'item-classification-select item-child-select';
  subcategorySelect.setAttribute('aria-label', '物品子级分类');
  state.subcategorySelect = subcategorySelect;
  searchRow.append(searchIcon, search, clearSearch, categorySelect, subcategorySelect);
  fillCategoryOptions(state);
  fillSubcategoryOptions(state);

  const layout = node('div', 'item-query-layout');
  const listPanel = node('section', 'item-list-panel');
  const listHeading = node('div', 'item-list-heading');
  listHeading.append(node('h3', '', '物品目录'));
  state.count = node('span', 'item-list-count', '读取中…');
  listHeading.append(state.count);
  const filtersHost = node('div', 'item-filters-host');
  state.list = node('div', 'item-result-list');
  state.list.setAttribute('role', 'list');
  listPanel.append(listHeading, filtersHost, state.list);
  createFilterBar(state, filtersHost);
  state.detail = node('section', 'item-detail-panel');
  state.detail.setAttribute('aria-label', '物品详情');
  state.detail.append(node('div', 'item-detail-placeholder', '从物品列表中选择一项，查看可用属性和说明。'));
  layout.append(listPanel, state.detail);

  root.append(intro, searchRow, layout);
  state.root.replaceChildren(root);

  search.addEventListener('input', () => {
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(() => renderList(state), 100);
  });
  populateFilters(state);
  renderList(state);

  categorySelect.addEventListener('change', () => {
    state.category = categorySelect.value;
    state.subcategory = '';
    fillSubcategoryOptions(state);
    state.manufacturerFilter = '';
    state.sizeFilter = '';
    state.selectedId = '';
    populateFilters(state);
    state.detail.replaceChildren(node('div', 'item-detail-placeholder', '从物品列表中选择一项，查看可用属性和说明。'));
    renderList(state);
  });
  subcategorySelect.addEventListener('change', () => {
    state.subcategory = subcategorySelect.value;
    state.selectedId = '';
    populateFilters(state);
    state.detail.replaceChildren(node('div', 'item-detail-placeholder', '从物品列表中选择一项，查看可用属性和说明。'));
    renderList(state);
  });
}

export function cancelItemLookupTool() {
  if (!activeState) return;
  const state = activeState;
  activeState = null;
  state.active = false;
  clearTimeout(state.searchTimer);
  state.controller.abort();
  state.detailController?.abort();
  state.loader?.cancel();
  document.querySelector('#modal-overlay .modal-content')?.classList.remove('item-query-modal');
}

document.addEventListener('toolmodal:closed', cancelItemLookupTool);
document.addEventListener('toolmodal:content-replaced', cancelItemLookupTool);

export function openItemLookupTool(body) {
  cancelItemLookupTool();
  addStylesheet();
  const modal = body.closest('.modal-content');
  modal?.classList.add('item-query-modal');
  const state = {
    active: true,
    root: node('div', 'item-query-loading'),
    controller: new AbortController(),
    detailController: null,
    searchTimer: null,
    manifest: null,
    entries: [],
    filtered: [],
    visibleCount: PAGE_LIMIT,
    category: '',
    subcategory: '',
    manufacturerFilter: '',
    sizeFilter: '',
    selectedId: '',
  };
  activeState = state;
  body.replaceChildren(state.root);
  const loader = createMissionLoader('正在建立物品目录连接', '正在读取分类索引与本地缓存…', false, {
    minimumDurationMs: 5000,
  });
  state.loader = loader;
  state.root.append(loader.element);
  void (async () => {
    let failure = null;
    try {
      state.manifest = await loadManifest(state);
      loader.update('物品索引已就绪 · 正在整理分类', `正在载入 ${state.manifest.total.toLocaleString()} 条物品索引…`);
      const index = await loadIndex(state, state.manifest);
      if (!state.active) return;
      state.entries = buildSearchEntries(index.items);
    } catch (error) { failure = error; }
    if (!state.active) return;
    if (!failure) {
      loader.update('物品目录已就绪 · 正在准备筛选器', '图片沿用项目蓝图已有资源，详情按需读取。');
    }
    await loader.finish(state.controller.signal);
    loader.cancel();
    state.loader = null;
    if (!state.active) return;
    if (failure) {
      const errorPanel = node('div', 'item-load-error');
      errorPanel.append(node('strong', '', '物品目录暂时无法读取'), node('p', '', failure.message || '请检查连接后重试。'));
      errorPanel.append(makeButton('重试', 'item-retry', () => openItemLookupTool(body)));
      state.root.replaceChildren(errorPanel);
      return;
    }
    buildInterface(state);
  })();
}
