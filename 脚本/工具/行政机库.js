const CYCLE_MS = 185 * 60 * 1000;
const CHARGE_MS = 120 * 60 * 1000;
const DISCHARGE_MS = 60 * 60 * 1000;
const INSERT_MS = 12 * 60 * 1000;
// 从 USSXC 行政机库同步状态的 serverNow - elapsedMs 反算出的绝对周期起点。
// 该起点按完整周期取模，后续周期由浏览器本地推算，不需要轮询接口。
const ABSOLUTE_CYCLE_START = Date.parse('2026-12-14T04:27:49.182Z');

const boards = [
    {
        number: '01',
        name: '行政人员访问协议计算板',
        location: '死局空间站',
        image: '/图片/行政机库原创/计算板-01.jpg',
        route: ['保险丝', '焰火联合主管密钥卡（红卡）', '主管人员通道门'],
        note: '先安装保险丝并使用红卡开启主管人员通道门，再前往计算板。',
    },
    {
        number: '02',
        name: '安全加密计算板',
        location: '死局空间站 · 机库',
        image: '/图片/行政机库原创/计算板-02.jpg',
        route: ['保险丝', '主管密钥卡（红卡）', '主管人员通道门', '安全密钥卡（蓝卡）', '安全通道门'],
        note: '需要依次通过主管人员通道和安全通道，红卡、蓝卡都要准备。',
    },
    {
        number: '03',
        name: '载具管理计算板',
        location: '死局空间站 · 机库',
        image: '/图片/行政机库原创/计算板-03.jpg',
        route: ['保险丝', '主管密钥卡（红卡）', '主管人员通道门', '安全密钥卡（蓝卡）', '安全通道门'],
        note: '与 02 号板共用空间站区域及红、蓝卡通行路线。',
    },
    {
        number: '04',
        name: '能源管理计算板',
        location: '轨道讣闻站',
        image: '/图片/行政机库原创/计算板-04.jpg',
        route: ['保险丝', '主管密钥卡（红卡）', '主管人员通道门', '保险丝'],
        note: '主管人员通道之后还需要一枚保险丝。',
    },
    {
        number: '05',
        name: '轨道定位计算板',
        location: '废墟空间站 · 幽灵竞技场',
        image: '/图片/行政机库原创/计算板-05.jpg',
        route: ['保险库定时门', '墓室钥匙卡'],
        note: '按参考路线进入保险库定时门区域，并准备墓室钥匙卡。',
    },
    {
        number: '06',
        name: '通讯组件计算板',
        location: '废墟空间站 · 幽灵竞技场',
        image: '/图片/行政机库原创/计算板-06.jpg',
        route: ['保险库定时门'],
        note: '路线标注需要通过保险库定时门。',
    },
    {
        number: '07',
        name: '工程维护计算板',
        location: '轨道讣闻站 · 机库',
        image: '/图片/行政机库原创/计算板-07.jpg',
        route: ['保险丝', '主管密钥卡（红卡）', '主管人员通道门', '保险丝', '安全密钥卡（蓝卡）', '安全通道门'],
        note: '需要两枚保险丝，并按顺序使用红卡、蓝卡通过两道权限门。',
    },
];

const keycards = [
    {
        color: 'red',
        label: '红卡',
        name: '焰火联合主管密钥卡',
        image: '/图片/行政机库原创/钥匙卡-主管红卡-重绘.jpg',
        location: '焰联-监控站-3-4、焰联-监控站-3-5',
        usage: '开启主管人员通道门',
    },
    {
        color: 'blue',
        label: '蓝卡',
        name: '焰火联合安全密钥卡',
        image: '/图片/行政机库原创/钥匙卡-安全蓝卡-重绘.jpg',
        location: '死局空间站、轨道讣闻站',
        usage: '开启安全通道门',
    },
    {
        color: 'gold',
        label: '幽灵竞技场',
        name: '墓室 钥匙卡',
        image: '/图片/行政机库原创/钥匙卡-墓室-重绘.jpg',
        location: '废墟空间站 · 幽灵竞技场',
        usage: '05 号轨道定位计算板路线列为前置物品',
    },
    {
        color: 'gold',
        label: '幽灵竞技场',
        name: '绝招 钥匙卡',
        image: '/图片/行政机库原创/钥匙卡-绝招-重绘.jpg',
        location: '废墟空间站 · 幽灵竞技场',
    },
    {
        color: 'gold',
        label: '幽灵竞技场',
        name: '荒地 钥匙卡',
        image: '/图片/行政机库原创/钥匙卡-荒地-重绘.jpg',
        location: '废墟空间站 · 幽灵竞技场',
    },
];

let tickHandle = 0;
let closeHandlersAttached = false;

function positiveModulo(value, divisor) {
    return ((value % divisor) + divisor) % divisor;
}

function formatDuration(ms, withDays = false) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const days = Math.floor(total / 86400);
    const hours = Math.floor((total % 86400) / 3600);
    const minutes = Math.floor((total % 3600) / 60);
    const seconds = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return `${withDays && days ? `${days}天 ` : ''}${pad(hours + (withDays ? 0 : days * 24))}:${pad(minutes)}:${pad(seconds)}`;
}

function formatBeijingTime(timestamp, includeDate = false) {
    const options = includeDate
        ? { timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }
        : { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false };
    return new Intl.DateTimeFormat('zh-CN', options).format(new Date(timestamp));
}

function currentCycleState(now = Date.now()) {
    const elapsedMs = positiveModulo(now - ABSOLUTE_CYCLE_START, CYCLE_MS);
    const cycleStart = now - elapsedMs;
    let phase;
    let phaseLabel;
    let phaseStart;
    let phaseEnd;
    let greenCount = 0;
    let nextLightAt = null;

    if (elapsedMs < CHARGE_MS) {
        phase = 'charging';
        phaseLabel = '充电阶段';
        phaseStart = 0;
        phaseEnd = CHARGE_MS;
        greenCount = Math.min(5, Math.floor(elapsedMs / (24 * 60 * 1000)));
        nextLightAt = Math.min(CHARGE_MS, (Math.floor(elapsedMs / (24 * 60 * 1000)) + 1) * 24 * 60 * 1000);
    } else if (elapsedMs < CHARGE_MS + DISCHARGE_MS) {
        phase = 'discharge';
        phaseLabel = '放电阶段';
        phaseStart = CHARGE_MS;
        phaseEnd = CHARGE_MS + DISCHARGE_MS;
        const dischargeElapsed = elapsedMs - CHARGE_MS;
        greenCount = dischargeElapsed < INSERT_MS
            ? 5
            : Math.max(0, 5 - Math.min(5, Math.floor((dischargeElapsed - INSERT_MS) / INSERT_MS) + 1));
        const nextDischargeLight = dischargeElapsed < INSERT_MS
            ? INSERT_MS
            : Math.min(DISCHARGE_MS, INSERT_MS + (Math.floor((dischargeElapsed - INSERT_MS) / INSERT_MS) + 1) * INSERT_MS);
        nextLightAt = CHARGE_MS + nextDischargeLight;
    } else {
        phase = 'cooldown';
        phaseLabel = '冷却阶段';
        phaseStart = CHARGE_MS + DISCHARGE_MS;
        phaseEnd = CYCLE_MS;
    }

    const canInsert = phase === 'discharge';
    const nextWindowStart = canInsert ? cycleStart + CHARGE_MS : cycleStart + (elapsedMs < CHARGE_MS ? CHARGE_MS : CYCLE_MS + CHARGE_MS);
    const windowEnd = canInsert ? cycleStart + CHARGE_MS + DISCHARGE_MS : nextWindowStart + DISCHARGE_MS;
    const remainingWindowMs = canInsert ? windowEnd - now : nextWindowStart - now;

    return {
        now,
        elapsedMs,
        cycleStart,
        phase,
        phaseLabel,
        phaseStart,
        phaseEnd,
        phaseRemaining: phaseEnd - elapsedMs,
        cycleRemaining: CYCLE_MS - elapsedMs,
        greenCount,
        nextLightAt,
        lightRemaining: nextLightAt == null ? null : nextLightAt - elapsedMs,
        canInsert,
        nextWindowStart,
        windowEnd,
        remainingWindowMs,
    };
}

function phaseDetails(state) {
    if (state.phase === 'charging') return `距下一盏灯点亮 ${formatDuration(state.lightRemaining)}`;
    if (state.phase === 'discharge') return `距下一盏灯熄灭 ${formatDuration(state.lightRemaining)}`;
    return `本阶段结束倒计时 ${formatDuration(state.phaseRemaining)}`;
}

function renderTimer(container) {
    const state = currentCycleState();
    const phasePercent = (state.elapsedMs / CYCLE_MS) * 100;
    const lightMarkup = Array.from({ length: 5 }, (_, index) => {
        let lightState = 'off';
        if (state.phase === 'cooldown') lightState = 'red';
        else if (index < state.greenCount) lightState = 'green';
        else if (state.phase === 'charging') lightState = 'red';
        return `<span class="eh-light is-${lightState}" aria-label="第 ${index + 1} 盏${lightState === 'green' ? '绿灯亮' : lightState === 'red' ? '红灯亮' : '灯灭'}"><i></i></span>`;
    }).join('');

    const windowTitle = state.canInsert ? '插卡窗口关闭倒计时' : '距离下次插卡窗口';
    const windowClock = state.canInsert
        ? `${formatBeijingTime(state.cycleStart + CHARGE_MS)} — ${formatBeijingTime(state.windowEnd)}`
        : `${formatBeijingTime(state.nextWindowStart, true)} — ${formatBeijingTime(state.nextWindowStart + DISCHARGE_MS, true)}`;

    container.querySelector('[data-eh-phase]').textContent = state.phaseLabel;
    container.querySelector('[data-eh-phase]').dataset.phase = state.phase;
    container.querySelector('[data-eh-insert]').textContent = state.canInsert ? '当前可插卡' : state.phase === 'cooldown' ? '冷却中 · 禁止插卡' : '充电中 · 不可插卡';
    container.querySelector('[data-eh-insert]').dataset.state = state.canInsert ? 'open' : state.phase === 'cooldown' ? 'cooldown' : 'closed';
    container.querySelector('[data-eh-cycle-left]').textContent = formatDuration(state.cycleRemaining, true);
    container.querySelector('[data-eh-elapsed]').textContent = formatDuration(state.elapsedMs, true);
    container.querySelector('[data-eh-phase-left]').textContent = formatDuration(state.phaseRemaining, true);
    container.querySelector('[data-eh-window-left]').textContent = formatDuration(state.remainingWindowMs, true);
    container.querySelector('[data-eh-window-title]').textContent = windowTitle;
    container.querySelector('[data-eh-window-clock]').textContent = windowClock;
    container.querySelector('[data-eh-light-note]').textContent = phaseDetails(state);
    container.querySelector('[data-eh-light-count]').textContent = `${state.greenCount} / 5 盏绿灯`;
    container.querySelector('[data-eh-lights]').innerHTML = lightMarkup;
    container.querySelector('[data-eh-progress]').style.setProperty('--eh-progress', `${phasePercent}%`);
    container.querySelector('[data-eh-marker]').style.left = `${phasePercent}%`;

    container.querySelectorAll('.eh-phase').forEach((item) => {
        const active = item.dataset.phase === state.phase;
        item.classList.toggle('is-current', active);
        item.setAttribute('aria-current', active ? 'step' : 'false');
    });
}

function boardMarkup(board) {
    const route = board.route.map((step, index) => `<span class="eh-route-step">${step}</span>${index < board.route.length - 1 ? '<span class="eh-route-arrow" aria-hidden="true">›</span>' : ''}`).join('');
    const searchable = `${board.number} ${board.name} ${board.location} ${board.route.join(' ')} ${board.note}`.toLowerCase();
    return `<details class="eh-board" data-location="${board.location}" data-search="${searchable}">
        <summary>
            <span class="eh-board-art"><img src="${board.image}" alt="${board.name}示意图" loading="lazy" decoding="async"><span class="eh-image-fallback">图片暂不可用</span><span class="eh-board-number">${board.number}</span></span>
            <span class="eh-board-summary-copy"><strong>${board.name}</strong><span class="eh-board-location">⌖ ${board.location}</span><span class="eh-board-open-hint">查看前置路线</span></span>
            <span class="eh-board-chevron" aria-hidden="true">⌄</span>
        </summary>
        <div class="eh-board-detail">
            <div class="eh-board-route-label">前置路线</div>
            <div class="eh-route">${route}</div>
            <p>${board.note}</p>
        </div>
    </details>`;
}

function openBoardDetails(container, query = '', location = '全部地点') {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    let visible = 0;
    container.querySelectorAll('.eh-board').forEach((card) => {
        const matchesQuery = !normalizedQuery || card.dataset.search.includes(normalizedQuery);
        const matchesLocation = location === '全部地点' || card.dataset.location.includes(location);
        const show = matchesQuery && matchesLocation;
        card.hidden = !show;
        if (show) visible += 1;
    });
    container.querySelector('[data-eh-results]').textContent = `显示 ${visible} / ${boards.length} 块计算板`;
    container.querySelector('[data-eh-empty]').hidden = visible > 0;
}

function renderKeycards() {
    return keycards.map((card) => `<article class="eh-keycard eh-keycard-${card.color}">
        <div class="eh-keycard-image"><img src="${card.image}" alt="${card.name}示意图" loading="lazy" decoding="async"><span class="eh-image-fallback">图片暂不可用</span></div>
        <div class="eh-keycard-copy"><span class="eh-keycard-label">${card.label}</span>
            <h3>${card.name}</h3>
            <p><b>获取地点</b>${card.location}</p>
            ${card.usage ? `<p><b>用途</b>${card.usage}</p>` : ''}
        </div>
    </article>`).join('');
}

export function cancelExecutiveHangarTool() {
    if (tickHandle) {
        window.clearInterval(tickHandle);
        tickHandle = 0;
    }
    document.querySelector('#modal-overlay .modal-content')?.classList.remove('executive-hangar-modal');
}

function attachCloseHandlers() {
    if (closeHandlersAttached) return;
    closeHandlersAttached = true;
    document.getElementById('modal-close-btn')?.addEventListener('click', cancelExecutiveHangarTool);
    document.getElementById('modal-overlay')?.addEventListener('click', (event) => {
        if (event.target === event.currentTarget) cancelExecutiveHangarTool();
    });
}

export function openExecutiveHangarTool(container) {
    cancelExecutiveHangarTool();
    attachCloseHandlers();
    container.closest('.modal-content')?.classList.add('executive-hangar-modal');
    container.innerHTML = `
        <main class="executive-hangar-tool">
            <section class="eh-hero" aria-label="行政机库实时周期">
                <header class="eh-heading">
                    <div><span class="eh-kicker">PYRO · EXECUTIVE HANGAR</span><h2>行政机库</h2><p>周期状态、插卡窗口与计算板路线一页查看</p></div>
                    <span class="eh-status" data-eh-insert>正在计算</span>
                </header>
                <div class="eh-dashboard">
                    <div class="eh-clock-block">
                        <span class="eh-overline">距离本轮周期结束</span>
                        <strong data-eh-cycle-left>--:--:--</strong>
                        <span class="eh-cycle-position">本轮已运行 <b data-eh-elapsed>--:--:--</b></span>
                    </div>
                    <div class="eh-readouts">
                        <article><span>当前阶段</span><b data-eh-phase>读取中</b><small>阶段剩余 <i data-eh-phase-left>--:--:--</i></small></article>
                        <article><span data-eh-window-title>距离下次插卡窗口</span><b data-eh-window-left>--:--:--</b><small data-eh-window-clock>--:--:--</small></article>
                        <article class="eh-lights-readout"><span>机库指示灯</span><b data-eh-light-count>-- / 5 盏绿灯</b><small data-eh-light-note>正在计算下一次灯光变化</small><div class="eh-lights" data-eh-lights aria-label="五盏机库指示灯"></div></article>
                    </div>
                </div>
                <div class="eh-cycle-track" aria-label="185 分钟周期进度">
                    <div class="eh-track-segment eh-track-charge"><span>充电 0–120 分钟</span></div>
                    <div class="eh-track-segment eh-track-discharge"><span>放电 120–180 分钟</span></div>
                    <div class="eh-track-segment eh-track-cooldown"><span>冷却 5 分钟</span></div>
                    <span class="eh-track-progress" data-eh-progress></span><span class="eh-track-marker" data-eh-marker></span>
                </div>
                <div class="eh-phase-list">
                    <article class="eh-phase" data-phase="charging"><b>01 · 充电</b><span>0–120 分钟</span><small>每 24 分钟亮起一盏绿灯，不可插卡</small></article>
                    <article class="eh-phase" data-phase="discharge"><b>02 · 放电</b><span>120–180 分钟</span><small>五灯全亮时开放插卡；之后每 12 分钟熄灭一盏</small></article>
                    <article class="eh-phase" data-phase="cooldown"><b>03 · 冷却</b><span>180–185 分钟</span><small>机库冷却，不可插卡；结束后进入下一轮</small></article>
                </div>
                <footer class="eh-anchor-line">
                    <span>绝对周期起点（北京时间）<b>2026-12-14 12:27:49.182</b></span>
                    <a href="https://ussxc.org/executive-hangar" target="_blank" rel="noopener noreferrer">参考 USSXC 页面 ↗</a>
                </footer>
            </section>

            <section class="eh-guide" aria-labelledby="eh-guide-title">
                <header class="eh-section-head"><div><span class="eh-kicker">ROUTE DATABASE</span><h2 id="eh-guide-title">1–7 号计算板路线</h2><p>按地点和前置条件查找，点开单项查看完整通行顺序。</p></div><span class="eh-count">7 块计算板</span></header>
                <div class="eh-filters">
                    <label class="eh-search"><span aria-hidden="true">⌕</span><input type="search" data-eh-search placeholder="搜索计算板、空间站、钥匙卡或前置条件" autocomplete="off"></label>
                    <label class="eh-location-filter"><span>地点</span><select data-eh-location><option>全部地点</option><option>死局空间站</option><option>轨道讣闻站</option><option>废墟空间站</option><option>幽灵竞技场</option></select></label>
                    <span class="eh-results" data-eh-results></span>
                </div>
                <div class="eh-board-grid">${boards.map(boardMarkup).join('')}</div>
                <p class="eh-empty" data-eh-empty hidden>没有匹配的计算板，请调整关键词或地点。</p>
            </section>

            <section class="eh-keycards" aria-labelledby="eh-keycards-title">
                <header class="eh-section-head"><div><span class="eh-kicker">ACCESS ITEMS</span><h2 id="eh-keycards-title">钥匙卡与通行权限</h2><p>先确认卡片颜色、获取区域和对应门禁，再规划路线。</p></div></header>
                <div class="eh-keycard-grid">${renderKeycards()}</div>
            </section>
        </main>`;

    const search = container.querySelector('[data-eh-search]');
    const location = container.querySelector('[data-eh-location]');
    const updateBoards = () => openBoardDetails(container, search.value, location.value);
    search.addEventListener('input', updateBoards);
    location.addEventListener('change', updateBoards);
    container.querySelectorAll('.eh-board-art img, .eh-keycard-image img').forEach((image) => {
        image.addEventListener('error', () => image.closest('.eh-board-art, .eh-keycard-image')?.classList.add('is-missing'), { once: true });
    });
    updateBoards();
    renderTimer(container);
    tickHandle = window.setInterval(() => {
        if (!container.isConnected || !document.getElementById('modal-overlay')?.classList.contains('show')) {
            cancelExecutiveHangarTool();
            return;
        }
        renderTimer(container);
    }, 1000);
}
