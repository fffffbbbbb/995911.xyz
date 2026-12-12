import { setInlineLoading } from '../公共/接口请求.js?v=loading-animation-6';

const RSI_ORIGIN = 'https://robertsspaceindustries.com';
const RSI_LISTING_URL = `${RSI_ORIGIN}/en/community/orgs/listing?sort=size_desc&search=&language%5B%5D=zh&pagesize=32&page=1`;
const QQ_GROUP_URL = 'https://qm.qq.com/q/WAH28EGcEK';
const QR_IMAGE_URL = encodeURI('/图片/舰队/讨口子神教群邀请.svg');
const FEATURED_ORG_ID = '517';
const PAGE_SIZE = 8;
let snapshotRequest;

function makeElement(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function makeExternalLink(url, label, className = '') {
    const link = makeElement('a', className, label);
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    return link;
}

function validateSnapshot(snapshot) {
    return Boolean(snapshot
        && snapshot.schemaVersion === 1
        && typeof snapshot.updatedAt === 'string'
        && Array.isArray(snapshot.orgs)
        && snapshot.orgs.length <= 100
        && snapshot.orgs.every((org) => org
            && /^[A-Za-z0-9_-]+$/.test(org.id)
            && typeof org.name === 'string' && org.name.length <= 120
            && typeof org.symbol === 'string' && org.symbol.length <= 40
            && Number.isSafeInteger(org.members)
            && ['language', 'archetype', 'commitment', 'recruiting', 'roleplay', 'imageUrl'].every((key) => typeof org[key] === 'string')));
}

function formatUpdatedAt(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '时间未知';
    return new Intl.DateTimeFormat('zh-CN', {
        timeZone: 'Asia/Shanghai',
        year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false,
    }).format(date);
}

function toOfficialImageUrl(value) {
    if (!value) return '';
    try {
        const url = new URL(value, RSI_ORIGIN);
        return url.origin === RSI_ORIGIN && url.pathname.startsWith('/media/') ? url.href : '';
    } catch {
        return '';
    }
}

function getFallbackSnapshot() {
    return fetch('/脚本/数据/舰队目录.json?v=4b362bf-100', { headers: { Accept: 'application/json' }, cache: 'no-store' })
        .then((response) => {
            if (!response.ok) throw new Error('无法读取本地舰队快照');
            return response.json();
        })
        .then((snapshot) => {
            if (!validateSnapshot(snapshot)) throw new Error('本地舰队快照格式不正确');
            return snapshot;
        });
}

async function getSnapshot() {
    let apiError;
    try {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        try {
            const response = await fetch('/api/fleets', {
                headers: { Accept: 'application/json' },
                cache: 'default',
                signal: controller.signal,
            });
            if (!response.ok) throw new Error(`舰队目录接口返回 ${response.status}`);
            const snapshot = await response.json();
            if (!validateSnapshot(snapshot)) throw new Error('舰队目录接口数据格式不正确');
            return { snapshot, fromCache: response.headers.get('X-Data-Stale') === '1' };
        } finally {
            clearTimeout(timeout);
        }
    } catch (error) {
        apiError = error;
    }

    try {
        return { snapshot: await getFallbackSnapshot(), fromCache: true };
    } catch (error) {
        throw new Error(`${apiError?.message || '在线目录暂不可用'}；${error.message}`);
    }
}

function getSnapshotOnce() {
    if (!snapshotRequest) snapshotRequest = getSnapshot();
    return snapshotRequest;
}

function createFeaturedCard() {
    const card = makeElement('section', 'fleet-featured-card');
    const detail = makeElement('div', 'fleet-featured-detail');
    detail.appendChild(makeElement('span', 'fleet-featured-eyebrow', '站长所在舰队 · 社区招募中'));
    detail.appendChild(makeElement('h3', 'fleet-featured-name', '讨口子神教'));
    detail.appendChild(makeElement('p', 'fleet-featured-subtitle', 'RSI 官方组织档案：讨口子神教-Begger Gang'));

    const badges = makeElement('div', 'fleet-featured-badges');
    badges.append(
        makeElement('span', '', 'RSI 组织编号 517'),
        makeElement('span', '', 'QQ群 853719849')
    );
    detail.appendChild(badges);

    const actions = makeElement('div', 'fleet-featured-actions');
    actions.appendChild(makeExternalLink(`${RSI_ORIGIN}/en/orgs/${FEATURED_ORG_ID}`, '查看舰队官网档案 ↗', 'fleet-official-link'));
    actions.appendChild(makeExternalLink(QQ_GROUP_URL, '快速加入 QQ 群 ↗', 'fleet-join-link'));
    detail.appendChild(actions);
    detail.appendChild(makeElement('p', 'fleet-featured-note', '玩家自建交流群，与 RSI 官方无关；请在加入前核对群名。'));

    const qrButton = makeElement('button', 'fleet-qr-open');
    qrButton.type = 'button';
    qrButton.setAttribute('aria-haspopup', 'dialog');
    qrButton.setAttribute('aria-label', '放大查看讨口子神教 QQ 群二维码');
    const qr = makeElement('img', 'fleet-qr-image');
    qr.src = QR_IMAGE_URL;
    qr.alt = '星际公民讨口子神教 QQ 群二维码，群号 853719849';
    qr.loading = 'lazy';
    qrButton.appendChild(qr);
    qrButton.appendChild(makeElement('span', 'fleet-qr-caption', '点击放大二维码'));

    const qrDialog = makeElement('dialog', 'fleet-qr-dialog');
    qrDialog.setAttribute('aria-label', '讨口子神教 QQ 群二维码');
    const dialogHeader = makeElement('header', 'fleet-qr-dialog-header');
    dialogHeader.appendChild(makeElement('h4', '', '扫码加入 QQ 群'));
    const closeButton = makeElement('button', 'fleet-qr-dialog-close', '×');
    closeButton.type = 'button';
    closeButton.setAttribute('aria-label', '关闭二维码预览');
    closeButton.addEventListener('click', () => qrDialog.close());
    dialogHeader.appendChild(closeButton);
    const enlargedQr = makeElement('img', 'fleet-qr-dialog-image');
    enlargedQr.src = QR_IMAGE_URL;
    enlargedQr.alt = '讨口子神教 QQ 群 853719849 的入群二维码';
    const dialogNote = makeElement('p', 'fleet-qr-dialog-note', '群号：853719849');
    qrDialog.append(dialogHeader, enlargedQr, dialogNote);
    qrButton.addEventListener('click', () => qrDialog.showModal());
    qrDialog.addEventListener('click', (event) => {
        if (event.target === qrDialog) qrDialog.close();
    });

    card.append(detail, qrButton, qrDialog);
    return card;
}

function translatedValue(value, map) {
    return map[value] || value || '未注明';
}

function createOrganizationCard(org, displayOrder) {
    const card = makeElement('article', 'fleet-org-card');
    const head = makeElement('div', 'fleet-org-head');
    const logoBox = makeElement('div', 'fleet-org-logo');
    const imageUrl = toOfficialImageUrl(org.imageUrl);
    if (imageUrl) {
        const logo = makeElement('img', '');
        logo.src = imageUrl;
        logo.alt = '';
        logo.loading = 'lazy';
        logo.addEventListener('error', () => {
            logo.remove();
            logoBox.classList.add('is-empty');
        }, { once: true });
        logoBox.appendChild(logo);
    } else {
        logoBox.classList.add('is-empty');
    }

    const identity = makeElement('div', 'fleet-org-identity');
    identity.appendChild(makeElement('span', 'fleet-org-order', `RSI 列表序 ${String(displayOrder).padStart(2, '0')}`));
    identity.appendChild(makeElement('h4', 'fleet-org-name', org.name));
    identity.appendChild(makeElement('span', 'fleet-org-symbol', org.symbol));
    head.append(logoBox, identity);
    card.appendChild(head);

    const details = makeElement('dl', 'fleet-org-details');
    const values = [
        ['类型', translatedValue(org.archetype, { Organization: '组织', Faith: '信仰', PMC: 'PMC' })],
        ['活跃度', translatedValue(org.commitment, { Casual: '休闲', Regular: '常规', Hardcore: '高强度' })],
        ['招募', translatedValue(org.recruiting, { Yes: '正在招募', No: '暂未招募' })],
        ['成员', `${org.members.toLocaleString('zh-CN')} 人`],
    ];
    values.forEach(([label, value]) => {
        const item = makeElement('div', 'fleet-org-detail');
        item.append(makeElement('dt', '', label), makeElement('dd', '', value));
        details.appendChild(item);
    });
    card.appendChild(details);

    if (org.roleplay === 'Yes') card.appendChild(makeElement('span', 'fleet-org-tag', '含角色扮演活动'));
    card.appendChild(makeExternalLink(`${RSI_ORIGIN}/en/orgs/${encodeURIComponent(org.id)}`, '查看 RSI 官网舰队 ↗', 'fleet-org-link'));
    return card;
}

function renderDirectory(host, snapshot, fromCache) {
    const shell = host.querySelector('.fleet-directory');
    const status = shell.querySelector('.fleet-directory-status');
    const search = shell.querySelector('.fleet-search-input');
    const list = shell.querySelector('.fleet-org-grid');
    const pagination = shell.querySelector('.fleet-pagination');
    const count = shell.querySelector('.fleet-result-count');
    const sourceNote = shell.querySelector('.fleet-source-note');
    const organizations = snapshot.orgs.filter((org) => org.id !== FEATURED_ORG_ID);
    let currentPage = 1;
    status.textContent = fromCache
        ? `本地快照 · ${formatUpdatedAt(snapshot.updatedAt)} 更新（在线目录暂不可用）`
        : `RSI 中文舰队排名快照 · ${formatUpdatedAt(snapshot.updatedAt)} 更新`;
    status.classList.toggle('is-stale', fromCache);
    sourceNote.textContent = `来源为 RSI 官方中文组织目录，按成员数降序收录前 100 名；每天北京时间 00:00 更新。本区当前显示 ${organizations.length} 个组织，更多舰队可查看右上方 RSI 官网完整列表。`;

    const drawPage = () => {
        const query = search.value.trim().toLocaleLowerCase();
        const filtered = organizations.filter((org) => [org.name, org.symbol, org.archetype, org.commitment]
            .some((value) => value.toLocaleLowerCase().includes(query)));
        const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
        currentPage = Math.min(currentPage, pageCount);
        const visible = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
        list.replaceChildren();
        if (!visible.length) {
            list.appendChild(makeElement('p', 'fleet-empty-state', '没有找到符合条件的舰队，试试舰队名称或缩写。'));
        } else {
            visible.forEach((org) => {
                const officialOrder = organizations.indexOf(org) + 1;
                list.appendChild(createOrganizationCard(org, officialOrder));
            });
        }
        count.textContent = filtered.length ? `找到 ${filtered.length} 个组织 · 第 ${currentPage}/${pageCount} 页` : '没有匹配结果';
        pagination.replaceChildren();
        const first = makeElement('button', 'fleet-page-button fleet-page-button-edge', '<<');
        first.type = 'button';
        first.setAttribute('aria-label', '跳到第一页');
        first.title = '跳到第一页';
        first.disabled = currentPage <= 1;
        first.addEventListener('click', () => { currentPage = 1; drawPage(); });

        const previous = makeElement('button', 'fleet-page-button', '上一页');
        previous.type = 'button';
        previous.disabled = currentPage <= 1;
        previous.addEventListener('click', () => { currentPage -= 1; drawPage(); });

        const next = makeElement('button', 'fleet-page-button', '下一页');
        next.type = 'button';
        next.disabled = currentPage >= pageCount;
        next.addEventListener('click', () => { currentPage += 1; drawPage(); });

        const last = makeElement('button', 'fleet-page-button fleet-page-button-edge', '>>');
        last.type = 'button';
        last.setAttribute('aria-label', '跳到最后一页');
        last.title = '跳到最后一页';
        last.disabled = currentPage >= pageCount;
        last.addEventListener('click', () => { currentPage = pageCount; drawPage(); });

        pagination.append(first, previous, next, last);
    };

    search.addEventListener('input', () => { currentPage = 1; drawPage(); });
    drawPage();
}

export function mountFleetDirectory(host) {
    const shell = makeElement('section', 'fleet-directory');
    const heading = makeElement('div', 'fleet-directory-heading');
    const copy = makeElement('div', 'fleet-directory-heading-copy');
    copy.append(makeElement('span', 'fleet-directory-eyebrow', 'STAR CITIZEN ORGANIZATIONS'), makeElement('h3', '', '寻找适合你的舰队'));
    const fullList = makeExternalLink(RSI_LISTING_URL, '查看 RSI 官网完整列表 ↗', 'fleet-full-list-link');
    heading.appendChild(copy);
    heading.appendChild(fullList);
    shell.appendChild(heading);
    shell.appendChild(createFeaturedCard());

    const listHeading = makeElement('div', 'fleet-list-heading');
    listHeading.append(makeElement('h4', '', '官方成员数排名前 100 的中文舰队'), makeElement('span', 'fleet-directory-status', '等待载入舰队目录'));
    shell.appendChild(listHeading);

    const searchRow = makeElement('div', 'fleet-search-row');
    const label = makeElement('label', 'fleet-search-label', '快速检索');
    const input = makeElement('input', 'fleet-search-input');
    input.type = 'search';
    input.placeholder = '输入舰队名称、缩写或类型';
    input.autocomplete = 'off';
    input.setAttribute('aria-label', '搜索舰队名称、缩写或类型');
    label.appendChild(input);
    searchRow.append(label, makeElement('span', 'fleet-result-count', ''));
    shell.appendChild(searchRow);

    const grid = makeElement('div', 'fleet-org-grid');
    shell.appendChild(grid);
    const pagination = makeElement('div', 'fleet-pagination');
    shell.appendChild(pagination);
    shell.appendChild(makeElement('p', 'fleet-source-note', ''));
    host.replaceChildren(shell);

    const loadDirectory = () => {
        const status = shell.querySelector('.fleet-directory-status');
        const loading = setInlineLoading(status, '正在载入 RSI 舰队目录');
        getSnapshotOnce()
            .then(async ({ snapshot, fromCache }) => {
                if (loading && !loading.element.isConnected) return;
                await loading?.finish();
                if (loading && !loading.element.isConnected) return;
                renderDirectory(host, snapshot, fromCache);
            })
            .catch(async (error) => {
                if (loading && !loading.element.isConnected) return;
                await loading?.finish();
                if (loading && !loading.element.isConnected) return;
                status.textContent = '舰队目录暂时无法载入';
                status.classList.add('is-stale');
                const message = makeElement('p', 'fleet-empty-state', `请稍后刷新，或直接打开 RSI 官方组织列表。(${error.message})`);
                grid.replaceChildren(message);
            });
    };

    const loadOnFleetSelection = (event) => {
        if (event.detail?.taskId !== '舰队') return;
        window.removeEventListener('tutorial-task-selected', loadOnFleetSelection);
        loadDirectory();
    };
    window.addEventListener('tutorial-task-selected', loadOnFleetSelection);
}
