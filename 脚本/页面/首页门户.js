import { treeData, taskContent } from '../数据/教程数据.js?v=avif-assets-1';
import { openWbccuHomeSummary } from '../工具/舰船升级查询.js?v=live-snapshot-10';
import { openUsdCnySummary } from '../工具/汇率查询.js?v=live-snapshot-10';
import { startSnapshotRefreshLoop } from '../公共/快照缓存.js?v=12';

const GUIDE_GROUPS = [
    {
        id: 'guide-preparation', number: '01', kicker: 'GETTING STARTED', title: '前置准备指南',
        description: '从注册账号、购买资格包与安装启动器，到完成游戏汉化和官网账户设置。',
        tasks: ['注册账号', '购买资格包', '准备启动器', '认识启动器', '汉化', '官网', '官网购买', '购物车入库', '官网退款', '官网功能', '官网个人', '个人主页', '个人账号', '账号设置', '消费账单', '个人机库']
    },
    {
        id: 'guide-community', number: '02', kicker: 'COMMUNITY', title: '社区指南',
        description: '社区交流、市场与礼物、玩家约定和舰队入口。',
        tasks: ['社区', '市场', '商品介绍', '礼物发送', '礼物领取', '村规', '舰队']
    },
    {
        id: 'guide-star-citizen', number: '03', kicker: 'STAR CITIZEN', title: '星际公民操作指南',
        description: '浏览游戏介绍、官方手册、核心玩法及 UEC 与 REC。',
        tasks: ['星际公民']
    },
    {
        id: 'guide-squadron-42', number: '04', kicker: 'SQUADRON 42', title: '42中队操作指南',
        description: '查看 42 中队项目介绍、开发进展与实机演示。',
        tasks: ['42中队']
    }
];

const TOOL_SEARCH_TERMS = {
    missions: ['任务', '合同', '奖励', '任务名', 'mission', 'contract'],
    blueprints: ['蓝图', '制造', '配方', '材料品质', 'blueprint'],
    cargo: ['飞船', '船', '货舱', '货箱', '货物网格', 'scu', 'cargo'],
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

function tutorialUrl(taskId) {
    return `/index.html?task=${encodeURIComponent(taskId)}`;
}

function createGuideCards() {
    const host = document.getElementById('portal-guide-grid');
    if (!host) return;
    const availableIds = new Set(collectTree(treeData).map((row) => row.id));

    GUIDE_GROUPS.forEach((group) => {
        const card = document.createElement('section');
        card.className = 'portal-guide-card';
        card.id = group.id;

        const kicker = document.createElement('span');
        kicker.className = 'portal-guide-kicker';
        kicker.textContent = `${group.number}  /  ${group.kicker}`;
        const title = document.createElement('h3');
        title.textContent = group.title;
        const description = document.createElement('p');
        description.textContent = group.description;
        const links = document.createElement('div');
        links.className = 'portal-guide-links';

        group.tasks.filter((taskId) => availableIds.has(taskId)).forEach((taskId) => {
            const entry = taskContent[taskId];
            const link = document.createElement('a');
            link.href = tutorialUrl(taskId);
            link.textContent = entry?.title || taskId;
            link.title = entry?.intro || entry?.title || taskId;
            links.appendChild(link);
        });

        card.append(kicker, title, description, links);
        if (group.tasks.length === 1) {
            const note = document.createElement('small');
            note.className = 'portal-guide-count';
            note.textContent = '当前对应 1 篇教程';
            card.appendChild(note);
        }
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

    const fleet = document.createElement('a');
    fleet.className = 'portal-tool-card portal-fleet-tool-card';
    fleet.href = tutorialUrl('舰队');
    fleet.innerHTML = '<span class="tool-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="m7 7.5 3 3m4 0 3-3m-10 9 3-3m4 0 3 3"/></svg></span><span class="tool-copy"><b class="tool-name">舰队目录</b><span class="tool-desc">浏览 RSI 中文舰队目录与招募信息</span></span><span class="tool-arrow">›</span>';
    host.appendChild(fleet);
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
    try {
        const response = await fetch('/脚本/数据/CommLink最新新闻.json', { cache: 'no-cache' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const snapshot = await response.json();
        if (!Array.isArray(snapshot.entries) || !snapshot.entries.length) throw new Error('新闻快照为空');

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
    } catch {
        createNewsFallback(host);
        if (stamp) stamp.textContent = '快照暂不可用，可直接打开 RSI 官方 Comm-Link';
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
    const autoplayDelay = 1500;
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
            || document.visibilityState === 'hidden'
            || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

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
