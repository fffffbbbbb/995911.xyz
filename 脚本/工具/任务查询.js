const PAGE_SIZE = 30;
const CATALOG_URL = '/api/missions/catalog';
const PREVIEW_CATALOG_URL = '/脚本/数据/任务目录.json';
const FAVORITES_KEY = 'sc_mission_ini_favorites';
const CATALOG_MEMORY_TTL = 15 * 60 * 60 * 1000;
let catalogPromise = null;
let catalogPromiseAt = 0;

function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function addOption(select, value, label) {
    const option = element('option', '', label);
    option.value = value;
    select.appendChild(option);
}

function formatNumber(value) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.round(number).toLocaleString('zh-CN') : '';
}

function createTag(label, kind) {
    return element('span', 'mission-tag' + (kind ? ' ' + kind : ''), label);
}

function readCatalog() {
    if (catalogPromise && Date.now() - catalogPromiseAt >= CATALOG_MEMORY_TTL) {
        catalogPromise = null;
        catalogPromiseAt = 0;
    }
    if (!catalogPromise) {
        catalogPromiseAt = Date.now();
        catalogPromise = fetch(CATALOG_URL, {
            headers: { Accept: 'application/json' },
            cache: 'default',
        }).then(async (response) => {
            if (!response.ok) throw new Error('任务目录读取失败（' + response.status + '）。请刷新页面，或稍后重试。');
            return response.json();
        }).then((payload) => {
            if (!payload || payload.schemaVersion !== 3 || !Array.isArray(payload.tasks)
                || !payload.tasks.every((task) => task && typeof task.id === 'string'
                    && typeof task.title === 'string' && typeof task.category === 'string')) {
                throw new Error('任务融合目录格式不正确，请刷新或联系维护者。');
            }
            return { ...payload, deliverySource: 'edge' };
        }).catch((error) => {
            return fetch(PREVIEW_CATALOG_URL, {
                headers: { Accept: 'application/json' },
                cache: 'no-cache',
            }).then(async (response) => {
                if (!response.ok) throw error;
                const payload = await response.json();
                if (!payload || payload.schemaVersion !== 3 || !Array.isArray(payload.tasks)) throw error;
                return { ...payload, deliverySource: 'preview', edgeError: error.message };
            }).catch(() => {
                catalogPromise = null;
                catalogPromiseAt = 0;
                throw error;
            });
        });
    }
    return catalogPromise;
}

function loadFavorites() {
    try {
        const ids = JSON.parse(localStorage.getItem(FAVORITES_KEY) || '[]');
        return new Set(Array.isArray(ids) ? ids.filter((id) => typeof id === 'string').slice(-500) : []);
    } catch (error) {
        return new Set();
    }
}

function saveFavorites(favorites) {
    try {
        localStorage.setItem(FAVORITES_KEY, JSON.stringify([...favorites].slice(-500)));
    } catch (error) {}
}

function setStatus(state, message, kind) {
    const status = state.host.querySelector('.mission-status');
    status.className = 'mission-status' + (kind ? ' ' + kind : '');
    status.textContent = message;
}

function appendStat(parent, label, value) {
    const stat = element('div', 'mission-stat');
    const valueNode = element('strong', 'mission-stat-value');
    if (Array.isArray(value)) {
        value.forEach((line) => valueNode.appendChild(element('span', 'mission-stat-line', line)));
    } else {
        valueNode.textContent = value;
    }
    stat.append(element('span', 'mission-stat-label', label), valueNode);
    parent.appendChild(stat);
}

function formatApiRewards(api) {
    if (!api) return ['未知'];
    const rewards = [];
    const min = Number(api.rewardMin);
    const max = Number(api.rewardMax);
    const currency = api.rewardCurrency || 'UEC';
    if (Number.isFinite(min) && min > 0 && Number.isFinite(max) && max > 0) {
        rewards.push((min === max ? formatNumber(min) : formatNumber(min) + '–' + formatNumber(max)) + ' ' + currency);
    } else if (Number.isFinite(min) && min > 0) {
        rewards.push(formatNumber(min) + '+ ' + currency);
    } else if (Number.isFinite(max) && max > 0) {
        rewards.push('最高 ' + formatNumber(max) + ' ' + currency);
    }
    if (api.blueprintRewards?.length) rewards.push('蓝图：' + api.blueprintRewards.join('、'));
    if (api.otherRewards?.length) rewards.push('其他：' + api.otherRewards.join('、'));
    if (api.reputationRewards?.length) rewards.push('声望：' + api.reputationRewards.join('；'));
    return rewards.length ? rewards : ['未知'];
}

function missionVariableLabel(token) {
    const value = String(token || '').toLowerCase();
    const name = value.split('|')[0];
    if (/^pickup\d*$/.test(name)) return '取货地点';
    if (/^dropoff\d*$/.test(name)) return '交付地点';
    if (/^(?:destination\d*|returnlocation)$/.test(name)) return '交付目的地';
    if (/^(?:location\d*|route|depth|lagrangelocation)$/.test(name)) return '任务地点';
    if (/scrip/i.test(name)) return '动态凭证数量';
    if (/(?:payment|payout|reward|credit)/i.test(name)) return '动态报酬';
    if (/^(?:targetname|ambushtarget|target)$/.test(name)) return '任务目标名称';
    if (/(?:killcount|itemstodestroy|checkpointcount|destroyprobeamount|amount|total|progress|count|remaining)/i.test(value)) return '目标进度数值';
    if (/^system$/.test(name)) return '星系';
    if (/^(?:item|ship|resourcetype|mineabletype|danger|contractor)/i.test(name)) return '任务参数';
    return '任务数据';
}

function formatMissionTemplate(text) {
    return String(text || '').replace(/~mission\(([^)]+)\)/gi, (_, token) => {
        return '【' + missionVariableLabel(token) + '由游戏任务填入】';
    }).replace(/%(?:\d+\$)?(?:\d+)?(?:ls|s|d|i|u|f|x)/gi, '【任务动态数值由游戏填入】')
        .replace(/<\/?EM\d+>/gi, '');
}

function appendLongText(parent, text, limit) {
    const value = String(text || '').trim();
    if (!value) return;
    const description = element('p', 'mission-card-description');
    const preview = value.length > limit ? value.slice(0, limit).trimEnd() + '…' : value;
    description.textContent = preview;
    parent.appendChild(description);
    if (value.length <= limit) return;
    const expand = element('button', 'mission-expand', '展开完整说明');
    expand.type = 'button';
    expand.setAttribute('aria-expanded', 'false');
    expand.addEventListener('click', () => {
        const expanded = expand.getAttribute('aria-expanded') === 'true';
        expand.setAttribute('aria-expanded', String(!expanded));
        expand.textContent = expanded ? '展开完整说明' : '收起说明';
        description.textContent = expanded ? preview : value;
    });
    parent.appendChild(expand);
}

function createMissionCard(task, state) {
    const card = element('article', 'mission-card');
    const heading = element('div', 'mission-card-heading');
    const titleWrap = element('div', 'mission-card-title-wrap');
    titleWrap.append(element('h3', 'mission-card-title', task.title), element('span', 'mission-localization-badge', '游戏内简体中文'));
    const favorite = element('button', 'mission-favorite', state.favorites.has(task.id) ? '★ 已收藏' : '☆ 收藏');
    favorite.type = 'button';
    favorite.setAttribute('aria-pressed', String(state.favorites.has(task.id)));
    favorite.addEventListener('click', () => {
        if (state.favorites.has(task.id)) state.favorites.delete(task.id);
        else state.favorites.add(task.id);
        saveFavorites(state.favorites);
        favorite.textContent = state.favorites.has(task.id) ? '★ 已收藏' : '☆ 收藏';
        favorite.setAttribute('aria-pressed', String(state.favorites.has(task.id)));
        if (state.favoritesOnly) renderPage(state);
        updateFavoriteButton(state);
    });
    heading.append(titleWrap, favorite);
    card.appendChild(heading);

    const tags = element('div', 'mission-card-tags');
    tags.appendChild(createTag(task.category));
    if (task.status) tags.appendChild(createTag(task.status, 'is-muted'));
    if (task.api) tags.appendChild(createTag('API 已配对', 'is-safe'));
    if (task.api?.illegal) tags.appendChild(createTag('非法任务', 'is-warning'));
    card.appendChild(tags);

    if (task.description) {
        card.appendChild(element('div', 'mission-description-source', '任务说明 · 汉化组 INI 原文'));
        appendLongText(card, formatMissionTemplate(task.description), 620);
    }

    const stats = element('div', 'mission-card-stats mission-stats-ini');
    appendStat(stats, '报酬 / 其他奖励', formatApiRewards(task.api));
    appendStat(stats, '地点', task.api?.starSystems?.length ? task.api.starSystems.join('、') : '未知');
    appendStat(stats, '任务发布者', task.api?.missionGiver || '未知');
    card.appendChild(stats);

    if (Array.isArray(task.objectives) && task.objectives.length) {
        const objectives = element('section', 'mission-game-localization');
        objectives.appendChild(element('h4', 'mission-objectives-heading', '目标与进度词条'));
        task.objectives.forEach((item, index) => {
            const objective = typeof item === 'string' ? { kind: 'step', text: item } : item;
            const labels = { short: '目标摘要', long: '详细目标', marker: '地图标记', endreason: '完成条件', step: '目标/流程' };
            const section = element('section', 'mission-localized-section');
            section.append(element('strong', 'mission-localized-label', (labels[objective.kind] || '目标/流程') + ' ' + (index + 1)),
                element('p', 'mission-localized-text', formatMissionTemplate(objective.text)));
            objectives.appendChild(section);
        });
        card.appendChild(objectives);
    }
    return card;
}

function updateFavoriteButton(state) {
    const button = state.host.querySelector('[data-action="favorites"]');
    button.textContent = state.favoritesOnly
        ? '返回全部任务（' + formatNumber(state.catalog.total) + '）'
        : '我的收藏（' + state.favorites.size + '）';
}

function filteredTasks(state) {
    const query = state.query.toLocaleLowerCase();
    return state.catalog.tasks.filter((task) => {
        if (state.hideIncomplete && !task.api) return false;
        if (state.favoritesOnly && !state.favorites.has(task.id)) return false;
        if (state.category && task.category !== state.category) return false;
        if (!query) return true;
        const haystack = [
            task.title, task.description, task.reward, task.id, task.category,
            task.api?.title, task.api?.debugName, task.api?.missionGiver, task.api?.faction,
            task.api?.rewardScope, ...(task.api?.starSystems || []),
            ...(task.api?.blueprintRewards || []), ...(task.api?.otherRewards || []),
            ...(task.api?.reputationRewards || []),
            ...(Array.isArray(task.objectives) ? task.objectives.map((item) => typeof item === 'string' ? item : item.text) : []),
            ...(Array.isArray(task.dynamicFields) ? task.dynamicFields.flatMap((field) => field.variables || []) : []),
        ].join('\n').toLocaleLowerCase();
        return haystack.includes(query);
    });
}

function renderPage(state) {
    const results = filteredTasks(state);
    const sort = state.host.querySelector('[data-role="sort"]').value;
    results.sort((a, b) => {
        const order = a.title.localeCompare(b.title, 'zh-CN') || a.id.localeCompare(b.id);
        return sort === 'desc' ? -order : order;
    });

    const pageCount = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
    state.page = Math.min(Math.max(1, state.page), pageCount);
    state.lastPage = pageCount;
    const start = (state.page - 1) * PAGE_SIZE;
    const visible = results.slice(start, start + PAGE_SIZE);
    const list = state.host.querySelector('.mission-list');
    list.replaceChildren();
    if (!visible.length) {
        list.appendChild(element('div', 'mission-empty', state.favoritesOnly
            ? '还没有符合条件的收藏任务。点击任务卡片上的“收藏”即可保存到本机。'
            : '没有找到符合条件的中文任务词条。可以换个关键词或清空类型筛选。'));
    } else {
        visible.forEach((task) => list.appendChild(createMissionCard(task, state)));
    }

    state.host.querySelector('[data-role="total"]').textContent =
        formatNumber(results.length) + ' 条符合当前筛选 · API 匹配 '
        + formatNumber(state.catalog.apiSource?.matched ?? 0) + ' / ' + formatNumber(state.catalog.total) + ' 条';
    const previous = state.host.querySelector('[data-action="previous"]');
    const next = state.host.querySelector('[data-action="next"]');
    previous.disabled = state.page <= 1;
    next.disabled = state.page >= pageCount;
    state.host.querySelector('.mission-page-label').textContent =
        '第 ' + state.page + ' / ' + pageCount + ' 页 · 每页 ' + PAGE_SIZE + ' 条';
    updateFavoriteButton(state);
}

function applySearch(state) {
    state.query = state.host.querySelector('[data-role="query"]').value.trim();
    state.category = state.host.querySelector('[data-role="category"]').value;
    state.page = 1;
    renderPage(state);
    setStatus(state, state.hideIncomplete
        ? '当前仅显示已匹配 API 的任务；搜索范围包括 INI 中文文本和 API 资料。'
        : '当前搜索完整 INI 任务目录；未匹配任务的 API 资料显示“未知”。');
}

function loadCatalog(state) {
    setStatus(state, '正在读取本地任务目录…', 'is-loading');
    state.host.querySelector('[data-role="total"]').textContent = '准备读取汉化目录';
    state.host.querySelector('[data-action="search"]').disabled = true;
    readCatalog().then((catalog) => {
        state.catalog = catalog;
        state.host.querySelector('[data-role="category"]').replaceChildren();
        addOption(state.host.querySelector('[data-role="category"]'), '', '全部任务类型');
        Object.keys(catalog.categories || {}).sort((a, b) => a.localeCompare(b, 'zh-CN'))
            .forEach((category) => addOption(state.host.querySelector('[data-role="category"]'),
                category, category + '（' + formatNumber(catalog.categories[category]) + '）'));
        state.host.querySelector('.mission-updated-label').textContent =
            'INI 更新：' + (catalog.source?.syncedAt
                ? new Date(catalog.source.syncedAt).toLocaleString('zh-CN') : '时间未提供')
            + ' · 每日检查一次';
        renderPage(state);
        const sources = catalog.deliverySource === 'edge'
            ? '当前读取 Cloudflare 边缘快照。'
            : '当前为本地预览数据；边缘接口暂不可用。';
        const matched = catalog.apiSource?.matched ?? 0;
        const total = catalog.total || catalog.tasks.length;
        const unmatched = Math.max(0, total - matched);
        setStatus(state, sources + ' INI 收录 ' + formatNumber(total) + ' 条，API 已补充 ' + formatNumber(matched)
            + ' 条已关联 API 资料；默认隐藏 ' + formatNumber(unmatched)
            + ' 条未匹配任务，取消勾选即可查看。', catalog.deliverySource === 'preview' ? 'is-stale' : '');
        state.host.querySelector('[data-action="search"]').disabled = false;
    }).catch((error) => {
        state.host.querySelector('[data-role="total"]').textContent = '任务目录暂不可用';
        state.host.querySelector('.mission-list').replaceChildren();
        setStatus(state, error.message || '任务目录读取失败，请稍后重试。', 'is-error');
        state.host.querySelector('[data-action="search"]').disabled = false;
    });
}

export function openMissionTool(container) {
    container.closest('.modal-content')?.classList.add('mission-modal-wide');
    container.innerHTML = [
        '<section class="mission-tool" aria-label="任务查询工具">',
        '<div class="mission-tool-intro"><div><span class="mission-tool-kicker">MISSION DATABASE</span><h3>任务查询</h3></div>',
        '<p>任务标题、说明和步骤以汉化组 INI 为准；API 匹配资料中的报酬、地点和发布者显示在正文下方。报酬可列出 UEC、蓝图、声望等多项内容。</p></div>',
        '<div class="mission-toolbar">',
        '<div class="mission-search-row"><input type="search" data-role="query" maxlength="100" placeholder="搜索任务名称、说明或词条键" aria-label="搜索任务名称或说明">',
        '<button type="button" data-action="search">搜索</button></div>',
        '<div class="mission-toolbar-actions">',
        '<label class="mission-sort-label">类型<select data-role="category"><option value="">读取类型…</option></select></label>',
        '<label class="mission-sort-label">名称排序<select data-role="sort"><option value="asc">中文名称 A → Z</option><option value="desc">中文名称 Z → A</option></select></label>',
        '<label class="mission-match-filter"><input type="checkbox" data-role="hide-incomplete" checked><span>隐藏不完整数据</span><small>仅显示已匹配 API 的任务</small></label>',
        '<button type="button" class="mission-secondary-button" data-action="favorites">我的收藏（0）</button>',
        '<button type="button" class="mission-text-button" data-action="clear">清空</button>',
        '</div></div>',
        '<div class="mission-results-heading"><strong data-role="total">准备读取融合目录</strong><span class="mission-updated-label">打开后读取边缘缓存快照</span></div>',
        '<div class="mission-status" role="status" aria-live="polite">正在准备中文任务列表…</div>',
        '<div class="mission-list"></div>',
        '<nav class="mission-pagination" aria-label="任务分页"><button type="button" class="mission-secondary-button" data-action="previous" disabled>上一页</button><span class="mission-page-label">第 1 页</span><button type="button" class="mission-secondary-button" data-action="next" disabled>下一页</button></nav>',
        '<p class="mission-data-note">每日流程更新 INI 与任务 API，并按任务内部标识和变体自动关联。INI 中文正文始终保留；报酬栏会列出 API 提供的 UEC、蓝图、声望和其他奖励，地点显示 API 星系，发布者显示 API 发布者。任务未关联到 API 或相应字段缺失时显示“未知”。目录发布到 R2，并由边缘接口缓存；打开本工具时读取一次目录。<a href="https://github.com/StarCitizenToolBox/LocalizationData/tree/main/chinese_(simplified)" target="_blank" rel="noopener noreferrer">查看汉化源 ↗</a></p>',
        '</section>',
    ].join('');

    const state = {
        host: container.querySelector('.mission-tool'),
        catalog: { tasks: [], total: 0, categories: {} },
        query: '',
        category: '',
        page: 1,
        lastPage: 1,
        favoritesOnly: false,
        hideIncomplete: true,
        favorites: loadFavorites(),
    };

    const queryInput = state.host.querySelector('[data-role="query"]');
    state.host.querySelector('[data-action="search"]').addEventListener('click', () => applySearch(state));
    queryInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') applySearch(state);
    });
    state.host.querySelector('[data-role="category"]').addEventListener('change', () => applySearch(state));
    state.host.querySelector('[data-role="sort"]').addEventListener('change', () => renderPage(state));
    state.host.querySelector('[data-role="hide-incomplete"]').addEventListener('change', (event) => {
        state.hideIncomplete = event.currentTarget.checked;
        state.page = 1;
        renderPage(state);
        setStatus(state, state.hideIncomplete
            ? '已隐藏未匹配 API 的任务；取消勾选可查看完整 INI 目录。'
            : '当前显示完整 INI 目录；未匹配任务的 API 资料显示“未知”。');
    });
    state.host.querySelector('[data-action="favorites"]').addEventListener('click', () => {
        state.favoritesOnly = !state.favoritesOnly;
        state.page = 1;
        renderPage(state);
        setStatus(state, state.favoritesOnly ? '收藏只保存在当前浏览器。' : '已返回完整 INI 中文任务目录。');
    });
    state.host.querySelector('[data-action="clear"]').addEventListener('click', () => {
        queryInput.value = '';
        state.host.querySelector('[data-role="category"]').value = '';
        state.host.querySelector('[data-role="hide-incomplete"]').checked = true;
        state.query = '';
        state.category = '';
        state.favoritesOnly = false;
        state.hideIncomplete = true;
        state.page = 1;
        renderPage(state);
        setStatus(state, '已清空搜索和类型筛选，并恢复默认的 API 匹配筛选。');
    });
    state.host.querySelector('[data-action="previous"]').addEventListener('click', () => {
        if (state.page > 1) { state.page--; renderPage(state); }
    });
    state.host.querySelector('[data-action="next"]').addEventListener('click', () => {
        if (state.page < state.lastPage) { state.page++; renderPage(state); }
    });

    loadCatalog(state);
}
