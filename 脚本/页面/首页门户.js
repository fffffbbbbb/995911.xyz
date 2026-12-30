import { treeData, taskContent } from '../数据/教程数据.js?v=avif-assets-1';
import { GUIDE_GROUPS, getGuideEntryCount, guidePageUrl } from './教程分类.js?v=guide-categories-7';
import { openWbccuHomeSummary } from '../工具/舰船升级查询.js?v=live-snapshot-12';
import { openUsdCnySummary } from '../工具/汇率查询.js?v=live-snapshot-10';
import { startSnapshotRefreshLoop } from '../公共/快照缓存.js?v=14';

const TOOL_SEARCH_TERMS = {
    missions: ['任务', '合同', '奖励', '任务名', 'mission', 'contract'],
    blueprints: ['蓝图', '制造', '配方', '材料品质', 'blueprint'],
    cargo: ['飞船', '船', '货舱', '货箱', '货物网格', 'scu', 'cargo'],
    ships: ['舰船查询', '舰船数据', '飞船信息', '船体耐久', '量子驱动器', 'ship', 'ships'],
    items: ['物品查询', '防具', '护甲', '武器', '服饰', '舰船设备', 'item', 'items'],
    starmap: ['星图', '星系', '星球', '恒星', '地点', '位置', '地图', 'starmap', 'location'],
    citizen: ['玩家', '公民', 'handle', 'citizen'],
    exchange: ['汇率', '美元', '人民币', '外汇', 'exchange'],
    'merchant-calculator': ['定价', '提现', '奸商', '交易计算'],
    'merchant-reports': ['避雷', '交易风险', '商家'],
    websites: ['网站', '网址', '官网链接'],
    errors: ['错误码', '报错', '故障'],
    'executive-hangar': ['行政机库', '钥匙卡', '机库指南'],
};

function collectTree(nodes, rows = []) {
    for (const node of nodes) {
        const content = taskContent[node.id];
        if (content) rows.push({ id: node.id, name: node.name, title: content.title, intro: content.intro || '' });
        if (node.children) collectTree(node.children, rows);
    }
    return rows;
}

function createGuideCards() {
    const host = document.getElementById('portal-guide-grid');
    if (!host) return;
    GUIDE_GROUPS.forEach((group) => {
        const card = document.createElement('a');
        card.className = 'portal-guide-card';
        card.id = group.id;
        card.href = guidePageUrl(group.id);

        const kicker = document.createElement('span');
        kicker.className = 'portal-guide-kicker';
        kicker.textContent = `${group.number}  /  ${group.kicker}`;
        const title = document.createElement('h3');
        title.textContent = group.title;
        const description = document.createElement('p');
        description.textContent = group.description;
        const footer = document.createElement('span');
        footer.className = 'portal-guide-card-footer';
        const count = document.createElement('small');
        count.className = 'portal-guide-count';
        count.textContent = `${getGuideEntryCount(group)} 个入口`;
        const action = document.createElement('span');
        action.className = 'portal-guide-action';
        action.textContent = '进入指南 →';
        footer.append(count, action);
        card.append(kicker, title, description, footer);
        host.appendChild(card);
    });
}

function createToolCards() {
    const host = document.getElementById('portal-tool-grid');
    const source = document.getElementById('right-sidebar');
    if (!host || !source) return;

    source.querySelectorAll('.tool-item[data-tool]').forEach((original) => {
        const toolId = original.dataset.tool;
        if (toolId === 'wbccu') return;
        const card = original.cloneNode(true);
        card.classList.remove('tool-item');
        card.classList.add('portal-tool-card');
        card.setAttribute('role', 'button');
        card.setAttribute('tabindex', '0');
        card.setAttribute('aria-label', `${original.querySelector('.tool-name')?.textContent || '工具'}，打开工具`);
        card.addEventListener('keydown', (event) => {
            if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                card.click();
            }
        });
        host.appendChild(card);
    });

}

const COMM_LINK_LOCAL_CACHE_KEY = 'portal_commlink_news_v1';

function readCommLinkLocalCache() {
    try {
        const cached = JSON.parse(localStorage.getItem(COMM_LINK_LOCAL_CACHE_KEY) || 'null');
        if (!cached || cached.version !== 1 || !Array.isArray(cached.snapshot?.entries) || !cached.snapshot.entries.length) return null;
        return { snapshot: cached.snapshot, expiresAt: Number(cached.expiresAt) || 0 };
    } catch {
        return null;
    }
}

function writeCommLinkLocalCache(snapshot, response) {
    const now = Date.now();
    const headerExpiry = Number(response?.headers?.get('X-Snapshot-Refresh-At'));
    const expiresAt = Number.isFinite(headerExpiry) && headerExpiry > now
        ? headerExpiry
        : now + 24 * 60 * 60 * 1000;
    try {
        localStorage.setItem(COMM_LINK_LOCAL_CACHE_KEY, JSON.stringify({ version: 1, savedAt: now, expiresAt, snapshot }));
    } catch {}
}

function renderCommLinkSnapshot(host, stamp, snapshot) {
    const fragment = document.createDocumentFragment();
    snapshot.entries.slice(0, 3).forEach((entry, index) => {
        const article = document.createElement('article');
        article.className = 'portal-news-item';
        const indexLabel = document.createElement('span');
        indexLabel.className = 'portal-news-index';
        indexLabel.textContent = String(index + 1).padStart(2, '0');
        const copy = document.createElement('div');
        copy.className = 'portal-news-copy';
        const link = document.createElement('a');
        link.href = entry.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = entry.title_zh || entry.title;
        if (entry.title_zh && entry.title) link.title = `原文：${entry.title}`;
        const description = document.createElement('p');
        description.textContent = entry.description_zh || entry.description || '打开 RSI 官方 Comm-Link 查看这条公告。';
        if (entry.description_zh && entry.description) description.title = `原文：${entry.description}`;
        const meta = document.createElement('small');
        meta.textContent = entry.published ? `RSI Comm-Link · ${entry.published}` : 'RSI 官方 Comm-Link';
        copy.append(link, description, meta);
        article.append(indexLabel, copy);
        fragment.appendChild(article);
    });
    host.replaceChildren(fragment);
    if (stamp && snapshot.fetchedAt) {
        const fetched = new Date(snapshot.fetchedAt);
        stamp.textContent = `官方新闻快照 · ${fetched.toLocaleDateString('zh-CN')}`;
    }
}

function createNewsFallback(host) {
    const link = document.createElement('a');
    link.className = 'portal-news-fallback';
    link.href = 'https://robertsspaceindustries.com/en/comm-link';
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = '打开 RSI 官方 Comm-Link 查看近期新闻 ↗';
    host.replaceChildren(link);
}

async function loadCommLinkNews() {
    const host = document.getElementById('portal-news-list');
    const stamp = document.getElementById('portal-news-stamp');
    if (!host) return;
    const cached = readCommLinkLocalCache();
    if (cached?.snapshot) renderCommLinkSnapshot(host, stamp, cached.snapshot);
    if (cached?.snapshot && cached.expiresAt > Date.now()) return;

    try {
        const localPreview = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);
        const newsApi = localPreview ? 'https://995911.xyz/api/commlink-news-v2' : '/api/commlink-news-v2';
        const response = await fetch(newsApi, { cache: 'no-store' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const snapshot = await response.json();
        if (!Array.isArray(snapshot.entries) || !snapshot.entries.length) throw new Error('新闻快照为空');
        writeCommLinkLocalCache(snapshot, response);
        renderCommLinkSnapshot(host, stamp, snapshot);
    } catch {
        if (cached?.snapshot) {
            if (stamp) stamp.textContent = '本地缓存 · 新闻更新暂不可用，显示最近快照';
        } else {
            createNewsFallback(host);
            if (stamp) stamp.textContent = '快照暂不可用，可直接打开 RSI 官方 Comm-Link';
        }
    }
}

function initPortalSearch() {
    const form = document.getElementById('portal-search-form');
    const input = document.getElementById('portal-search-input');
    const results = document.getElementById('portal-search-results');
    if (!form || !input || !results) return;
    const pages = collectTree(treeData);
    const tools = Array.from(document.querySelectorAll('#right-sidebar .tool-item[data-tool]'))
        .filter((item) => item.dataset.tool !== 'wbccu')
        .map((item) => ({
            id: item.dataset.tool,
            name: item.querySelector('.tool-name')?.textContent.trim() || '工具',
            description: item.querySelector('.tool-desc')?.textContent.trim() || '',
        }));

    form.addEventListener('submit', (event) => {
        event.preventDefault();
        const query = input.value.trim().toLocaleLowerCase();
        if (!query) {
            results.textContent = '输入教程名称或游戏术语开始搜索。';
            return;
        }
        const matches = pages.filter((page) => {
            const articleText = document.getElementById(`section-${page.id}`)?.textContent || '';
            return `${page.name} ${page.title} ${page.intro} ${articleText}`.toLocaleLowerCase().includes(query);
        }).slice(0, 6);
        const matchingTools = tools.filter((tool) => {
            const directMatch = `${tool.name} ${tool.description}`.toLocaleLowerCase().includes(query);
            const synonymMatch = (TOOL_SEARCH_TERMS[tool.id] || []).some((term) => query.includes(term.toLocaleLowerCase()));
            return directMatch || synonymMatch;
        }).slice(0, 4);
        if (!matches.length && !matchingTools.length) {
            results.textContent = '没有找到匹配的教程或工具。可以换一个中文游戏术语再试。';
            return;
        }
        const groups = document.createDocumentFragment();
        if (matches.length) {
            const section = document.createElement('div');
            section.className = 'portal-search-group';
            const label = document.createElement('span');
            label.className = 'portal-search-group-label';
            label.textContent = '教程';
            const list = document.createElement('div');
            list.className = 'portal-search-results-list';
            matches.forEach((page) => {
                const link = document.createElement('a');
                link.href = tutorialUrl(page.id);
                link.textContent = page.title;
                list.appendChild(link);
            });
            section.append(label, list);
            groups.appendChild(section);
        }
        if (matchingTools.length) {
            const section = document.createElement('div');
            section.className = 'portal-search-group';
            const label = document.createElement('span');
            label.className = 'portal-search-group-label';
            label.textContent = '相关工具';
            const list = document.createElement('div');
            list.className = 'portal-search-results-list';
            matchingTools.forEach((tool) => {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'portal-search-tool-result';
                button.textContent = tool.name;
                button.addEventListener('click', () => document.querySelector(`.portal-tool-card[data-tool="${tool.id}"]`)?.click());
                list.appendChild(button);
            });
            section.append(label, list);
            groups.appendChild(section);
        }
        results.replaceChildren(groups);
    });
}

function initPortalMenu() {
    const button = document.getElementById('portal-menu-toggle');
    const nav = document.getElementById('portal-nav');
    if (!button || !nav) return;
    button.addEventListener('click', () => {
        const expanded = button.getAttribute('aria-expanded') === 'true';
        button.setAttribute('aria-expanded', String(!expanded));
        nav.classList.toggle('is-open', !expanded);
    });
    nav.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => {
        button.setAttribute('aria-expanded', 'false');
        nav.classList.remove('is-open');
    }));
}

function initWbccuCardInteraction(card) {
    if (!card || card.dataset.wbccuInteractionReady === 'true') return;
    card.dataset.wbccuInteractionReady = 'true';
    card.setAttribute('role', 'group');
    card.setAttribute('aria-label', 'WBCCU 近期方案');
    card.removeAttribute('title');
    card.removeAttribute('tabindex');

    const state = {
        enabled: false,
        expanded: false,
        touchPinned: false,
        pointerInside: false,
        currentIndex: 0,
        savedIndex: 0,
        rowCount: 0,
        rowStep: 0,
        collapsedHeight: 0,
        expandedHeight: 0,
        viewport: null,
        track: null,
        timer: null,
        transitionTimer: null,
    };
    const animationDuration = 680;
    const autoplayDelay = 2000;
    const supportsHover = window.matchMedia('(hover: hover)').matches;

    function clearTimers() {
        clearTimeout(state.timer);
        clearTimeout(state.transitionTimer);
        state.timer = null;
        state.transitionTimer = null;
    }

    function setTrackIndex(index) {
        if (!state.track) return;
        state.track.style.transform = `translateY(${-index * state.rowStep}px)`;
    }

    function startAutoplay(delay = autoplayDelay) {
        clearTimeout(state.timer);
        if (!state.enabled || state.expanded || state.pointerInside || state.touchPinned
            || document.visibilityState === 'hidden') return;

        state.timer = setTimeout(() => {
            if (!state.enabled || state.expanded || state.pointerInside || state.touchPinned) return;
            if (state.currentIndex >= state.rowCount - 1) {
                state.currentIndex = state.rowCount;
                setTrackIndex(state.currentIndex);
                state.transitionTimer = setTimeout(() => {
                    if (state.expanded || !state.track) return;
                    state.track.classList.add('is-wbccu-resetting');
                    state.currentIndex = 0;
                    setTrackIndex(0);
                    void state.track.offsetHeight;
                    state.track.classList.remove('is-wbccu-resetting');
                    startAutoplay();
                }, animationDuration);
                return;
            }
            state.currentIndex += 1;
            setTrackIndex(state.currentIndex);
            startAutoplay();
        }, delay);
    }

    function expandCard() {
        if (!state.enabled || state.expanded) return;
        clearTimers();
        state.savedIndex = state.currentIndex % state.rowCount;
        state.currentIndex = 0;
        state.expanded = true;
        card.classList.add('is-wbccu-expanded');
        card.setAttribute('aria-expanded', 'true');
        requestAnimationFrame(() => {
            if (!state.expanded || !state.viewport || !state.track) return;
            state.track.classList.remove('is-wbccu-resetting');
            state.track.style.transform = 'translateY(0px)';
            state.viewport.style.height = `${state.expandedHeight}px`;
        });
    }

    function collapseCard() {
        if (!state.expanded) return;
        clearTimers();
        state.expanded = false;
        state.currentIndex = state.savedIndex % state.rowCount;
        card.classList.remove('is-wbccu-expanded');
        card.setAttribute('aria-expanded', 'false');
        if (state.viewport && state.track) {
            state.viewport.style.height = `${state.expandedHeight}px`;
            requestAnimationFrame(() => {
                if (state.expanded || !state.viewport || !state.track) return;
                state.viewport.style.height = `${state.collapsedHeight}px`;
                setTrackIndex(state.currentIndex);
            });
        }
        state.transitionTimer = setTimeout(() => {
            state.transitionTimer = null;
            if (!state.expanded) startAutoplay();
        }, animationDuration);
    }

    function configureRenderedSummary(rowCount) {
        const wasExpanded = state.expanded;
        const shouldRemainExpanded = wasExpanded || state.touchPinned || state.pointerInside;
        const resumeIndex = wasExpanded ? state.savedIndex : state.currentIndex;
        clearTimers();
        state.expanded = false;
        state.enabled = rowCount > 3;
        state.rowCount = rowCount;
        state.viewport = card.querySelector('.home-wbccu-viewport');
        state.track = card.querySelector('.home-wbccu-list');

        if (!state.enabled || !state.viewport || !state.track) {
            state.enabled = false;
            state.currentIndex = 0;
            state.touchPinned = false;
            card.classList.remove('is-wbccu-expandable', 'is-wbccu-expanded');
            card.setAttribute('role', 'group');
            card.removeAttribute('aria-expanded');
            card.removeAttribute('aria-disabled');
            card.removeAttribute('tabindex');
            return;
        }

        const originalRows = [...state.track.querySelectorAll('.home-wbccu-row:not(.is-wbccu-clone)')];
        const visibleRows = originalRows.slice(0, 3);
        const firstRow = originalRows[0];
        const secondRow = originalRows[1];
        const thirdRow = visibleRows[2];
        const lastRow = originalRows[originalRows.length - 1];
        state.rowStep = secondRow.offsetTop - firstRow.offsetTop;
        state.collapsedHeight = thirdRow.offsetTop + thirdRow.offsetHeight;
        state.expandedHeight = lastRow.offsetTop + lastRow.offsetHeight;
        state.currentIndex = ((resumeIndex % rowCount) + rowCount) % rowCount;
        state.viewport.style.height = `${state.collapsedHeight}px`;
        state.track.classList.remove('is-wbccu-resetting');
        setTrackIndex(state.currentIndex);
        card.classList.add('is-wbccu-expandable');
        card.classList.remove('is-wbccu-expanded');
        card.setAttribute('role', 'button');
        card.setAttribute('aria-label', `${rowCount} 组 WBCCU 方案。悬停或点击查看全部`);
        card.setAttribute('aria-expanded', 'false');
        card.removeAttribute('aria-disabled');
        card.tabIndex = 0;

        if (shouldRemainExpanded) expandCard();
        else startAutoplay();
    }

    card.addEventListener('wbccu:summary-rendered', (event) => configureRenderedSummary(event.detail?.rowCount || 0));
    if (supportsHover) {
        card.addEventListener('mouseenter', () => {
            state.pointerInside = true;
            expandCard();
        });
        card.addEventListener('mouseleave', () => {
            state.pointerInside = false;
            if (!state.touchPinned) collapseCard();
        });
    }
    card.addEventListener('focusin', expandCard);
    card.addEventListener('focusout', (event) => {
        if (card.contains(event.relatedTarget) || state.pointerInside || state.touchPinned) return;
        collapseCard();
    });
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') {
            clearTimers();
            if (state.currentIndex >= state.rowCount && state.track) {
                state.track.classList.add('is-wbccu-resetting');
                state.currentIndex = 0;
                setTrackIndex(0);
                void state.track.offsetHeight;
                state.track.classList.remove('is-wbccu-resetting');
            }
            return;
        }
        startAutoplay();
    });
    card.addEventListener('click', () => {
        if (!state.enabled) return;
        if (window.matchMedia('(hover: none)').matches) {
            // Mobile browsers may synthesize mouse hover after a tap and never send mouseleave.
            state.pointerInside = false;
            state.touchPinned = !state.touchPinned;
            if (state.touchPinned) expandCard();
            else collapseCard();
            return;
        }
        expandCard();
    });
    card.addEventListener('keydown', (event) => {
        if (!state.enabled) return;
        if (event.key === 'Escape') {
            state.touchPinned = false;
            collapseCard();
            card.blur();
            return;
        }
        if (event.key !== 'Enter' && event.key !== ' ') return;
        event.preventDefault();
        expandCard();
    });
    document.addEventListener('pointerdown', (event) => {
        if (state.touchPinned && !card.contains(event.target)) {
            state.touchPinned = false;
            collapseCard();
        }
    });
}

function initHeroData() {
    const wbccu = document.getElementById('home-wbccu-result');
    const rates = document.getElementById('home-usd-cny-result');
    const wbccuCard = document.querySelector('.portal-wbccu-card');
    initWbccuCardInteraction(wbccuCard);
    if (wbccu) startSnapshotRefreshLoop('wbccu', ({ initial, forceRefresh }) => openWbccuHomeSummary(wbccu, { initial, forceRefresh }));
    if (rates) startSnapshotRefreshLoop('rates', ({ initial, forceRefresh }) => openUsdCnySummary(rates, { initial, forceRefresh }));
}

export function initPortalHome() {
    if (!document.body.classList.contains('portal-home-view')) return;
    createGuideCards();
    createToolCards();
    initPortalSearch();
    initPortalMenu();
    initHeroData();
    void loadCommLinkNews();
}

