import { treeData, taskContent } from '../数据/教程数据.js?v=avif-assets-2';
import { navigateToTask } from './导航树.js?v=tutorial-reader-4';
import { appendSiteFooter } from './页脚.js?v=avif-assets-1';
import { createSimPlayer } from '../模拟/播放器.js';
import { registerFlow } from '../模拟/注册流程.js';
import { packageFlow } from '../模拟/资格包购买.js';
import { localizationFlow } from '../模拟/汉化流程.js';
import { launcherFlow } from '../模拟/认识启动器.js';
import { mountProductCatalog } from '../模拟/商品介绍.js?v=product-images-2';
import { mountGiftGuide } from '../模拟/礼物领取.js';
import { mountGiftSendGuide } from '../模拟/礼物发送.js';
import { mountOfficialStoreGuide } from '../模拟/官网购买.js?v=4b362bf-105';
import { mountFleetDirectory } from './舰队目录.js?v=loading-animation-6';

const simulatorConfigs = { register: registerFlow, package: packageFlow, localization: localizationFlow, launcher: launcherFlow };

function createErrorGuide(slide) {
    const card = document.createElement('article');
    card.className = 'error-guide';

    const heading = document.createElement('div');
    heading.className = 'error-guide-heading';
    const code = document.createElement('span');
    code.className = 'error-guide-code';
    code.textContent = slide.code;
    const titleWrap = document.createElement('div');
    const product = document.createElement('span');
    product.className = 'error-guide-product';
    product.textContent = slide.product;
    const title = document.createElement('h3');
    title.className = 'error-guide-title';
    title.textContent = slide.title;
    titleWrap.append(product, title);
    heading.append(code, titleWrap);
    card.appendChild(heading);

    const evidence = document.createElement('div');
    evidence.className = 'error-guide-evidence';
    const evidenceLabel = document.createElement('span');
    if (slide.image) {
        evidence.classList.add('has-official-image');
        evidenceLabel.className = 'error-evidence-label is-official';
        evidenceLabel.textContent = 'RSI 官方截图';
        const image = document.createElement('img');
        image.className = 'error-official-image';
        image.src = slide.image;
        image.alt = slide.imageAlt || (slide.code + ' 官方报错截图');
        image.loading = 'lazy';
        evidence.append(evidenceLabel, image);
    } else {
        evidenceLabel.className = 'error-evidence-label is-simulated';
        evidenceLabel.textContent = '模拟示意 · 非实拍';
        const mock = document.createElement('div');
        mock.className = 'error-mock-window';
        mock.setAttribute('role', 'img');
        mock.setAttribute('aria-label', '模拟错误弹窗，非实拍：' + slide.code + '，' + slide.dialogMessage);
        const mockHeader = document.createElement('div');
        mockHeader.className = 'error-mock-header';
        const mockBrand = document.createElement('span');
        mockBrand.textContent = slide.dialogTitle;
        const mockClose = document.createElement('span');
        mockClose.className = 'error-mock-close';
        mockClose.textContent = '×';
        mockHeader.append(mockBrand, mockClose);
        const mockMessage = document.createElement('p');
        mockMessage.className = 'error-mock-message';
        mockMessage.textContent = slide.dialogMessage;
        const mockButton = document.createElement('span');
        mockButton.className = 'error-mock-button';
        mockButton.textContent = 'OK';
        mock.append(mockHeader, mockMessage, mockButton);
        evidence.append(evidenceLabel, mock);
    }
    card.appendChild(evidence);

    const causeLabel = document.createElement('h4');
    causeLabel.className = 'error-guide-section-title';
    causeLabel.textContent = '这通常表示';
    const cause = document.createElement('p');
    cause.className = 'error-guide-copy';
    cause.textContent = slide.cause;
    card.append(causeLabel, cause);

    const actionsLabel = document.createElement('h4');
    actionsLabel.className = 'error-guide-section-title';
    actionsLabel.textContent = '建议先检查';
    const actions = document.createElement('ul');
    actions.className = 'error-guide-actions';
    slide.actions.forEach((action) => {
        const item = document.createElement('li');
        item.textContent = action;
        actions.appendChild(item);
    });
    card.append(actionsLabel, actions);

    const source = document.createElement('a');
    source.className = 'error-guide-source';
    source.href = slide.sourceUrl;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    source.textContent = '查看来源：' + slide.sourceLabel + ' ↗';
    card.appendChild(source);

    return card;
}

function createCommunityRuleCards(slide) {
    const section = document.createElement('section');
    section.className = 'community-rule-section';
    const grid = document.createElement('div');
    grid.className = 'community-rule-grid';

    slide.rules.forEach((rule) => {
        const card = document.createElement('article');
        card.className = 'community-rule-card';
        const category = document.createElement('span');
        category.className = 'community-rule-category' + (rule.category === '社区互助约定' ? ' is-community' : ' is-official');
        category.textContent = rule.category;
        const title = document.createElement('h3');
        title.textContent = rule.title;
        const copy = document.createElement('p');
        copy.textContent = rule.text;
        card.append(category, title, copy);

        if (rule.sources?.length) {
            const sources = document.createElement('div');
            sources.className = 'community-rule-sources';
            rule.sources.forEach((sourceData) => {
                const source = document.createElement('a');
                source.href = sourceData.url;
                source.target = '_blank';
                source.rel = 'noopener noreferrer';
                source.textContent = sourceData.label + ' ↗';
                sources.appendChild(source);
            });
            card.appendChild(sources);
        }
        grid.appendChild(card);
    });

    section.appendChild(grid);
    if (slide.note) {
        const note = document.createElement('p');
        note.className = 'community-rule-note';
        note.textContent = slide.note;
        if (slide.noteSource?.url) {
            const source = document.createElement('a');
            source.href = slide.noteSource.url;
            source.target = '_blank';
            source.rel = 'noopener noreferrer';
            source.textContent = slide.noteSource.label + ' ↗';
            note.append(' ', source);
        }
        section.appendChild(note);
    }
    return section;
}

function createWebsiteGroup(slide) {
    const group = document.createElement('section');
    group.className = 'website-group';

    const title = document.createElement('h3');
    title.className = 'website-group-title';
    title.textContent = slide.title;
    group.appendChild(title);

    const grid = document.createElement('div');
    grid.className = 'website-grid';
    slide.sites.forEach((site) => {
        const card = document.createElement('article');
        card.className = 'website-card';

        const heading = document.createElement('div');
        heading.className = 'website-card-heading';
        const name = document.createElement('a');
        name.className = 'website-card-link';
        name.href = site.url;
        name.target = '_blank';
        name.rel = 'noopener noreferrer';
        name.textContent = site.name;
        const kind = document.createElement('span');
        kind.className = 'website-card-kind' + (site.kind === 'official' ? ' is-official' : '');
        kind.textContent = site.kind === 'official' ? 'RSI 官方' : '社区工具';
        heading.append(name, kind);
        card.appendChild(heading);

        const description = document.createElement('p');
        description.className = 'website-card-description';
        description.textContent = site.description;
        card.appendChild(description);

        if (site.note) {
            const note = document.createElement('p');
            note.className = 'website-card-note';
            note.textContent = site.note;
            card.appendChild(note);
        }

        const action = document.createElement('a');
        action.className = 'website-card-action';
        action.href = site.url;
        action.target = '_blank';
        action.rel = 'noopener noreferrer';
        action.textContent = '打开网站 ↗';
        card.appendChild(action);
        grid.appendChild(card);
    });

    group.appendChild(grid);
    return group;
}

export function createSectionOverviewCards(slide) {
    const grid = document.createElement('div');
    grid.className = 'section-overview-grid';

    const icons = {
        store: '<path d="M3 9h18l-2-6H5L3 9Z"/><path d="M4 9v11h16V9M9 20v-7h6v7M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/>',
        support: '<circle cx="12" cy="12" r="9"/><path d="M8 14s1.5 2 4 2 4-2 4-2M9 9h.01M15 9h.01M12 3v2M21 12h-2M5 12H3"/>',
        account: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0M19 4l2 2-2 2"/>',
        market: '<path d="M20 13 11 22 2 13V3h10l8 10Z"/><circle cx="7.5" cy="8" r="1.5"/>',
        rules: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
        fleet: '<circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="m7 7.5 3 3m4 0 3-3m-10 9 3-3m4 0 3 3"/>',
        products: '<path d="m12 3 9 5-9 5-9-5 9-5Z"/><path d="M3 8v9l9 5 9-5V8M12 13v9M7.5 5.5l9 5"/>',
        'gift-send': '<path d="M20 12v10H4V12M2 7h20v5H2zM12 7v15M12 7H8.5a2.5 2.5 0 1 1 2.5-2.5V7Zm0 0h3.5A2.5 2.5 0 1 0 13 4.5V7Z"/><path d="m16 3 3-2m-3 2 3 2"/>',
        'gift-receive': '<path d="M20 12v10H4V12M2 7h20v5H2zM12 7v15M12 7H8.5a2.5 2.5 0 1 1 2.5-2.5V7Zm0 0h3.5A2.5 2.5 0 1 0 13 4.5V7Z"/><path d="M19 2v4m-2-2h4"/>'
    };

    slide.items.forEach((item) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'section-overview-card';
        card.dataset.taskId = item.taskId;
        if (item.anchorId) card.dataset.anchorId = item.anchorId;
        card.setAttribute('aria-label', `${item.title}：${item.description}`);

        const icon = document.createElement('span');
        icon.className = 'section-overview-icon';
        icon.setAttribute('aria-hidden', 'true');
        icon.innerHTML = `<svg viewBox="0 0 24 24">${icons[item.icon] || icons.support}</svg>`;

        const copy = document.createElement('span');
        copy.className = 'section-overview-copy';
        const title = document.createElement('span');
        title.className = 'section-overview-title';
        title.textContent = item.title;
        const description = document.createElement('span');
        description.className = 'section-overview-description';
        description.textContent = item.description;
        copy.append(title, description);

        const arrow = document.createElement('span');
        arrow.className = 'section-overview-arrow';
        arrow.setAttribute('aria-hidden', 'true');
        arrow.textContent = '›';

        card.append(icon, copy, arrow);
        card.addEventListener('click', () => {
            const navigation = new CustomEvent('tutorial-navigate-request', {
                cancelable: true,
                detail: { taskId: item.taskId, anchorId: item.anchorId || '' },
            });
            if (!window.dispatchEvent(navigation)) return;
            const didNavigate = navigateToTask(item.taskId, item.anchorId || '');
            if (didNavigate && item.anchorId) {
                window.setTimeout(() => {
                    document.getElementById(item.anchorId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }, 80);
            }
        });
        grid.appendChild(card);
    });

    return grid;
}

// GENERATE ARTICLES
    // =====================================================================
    export function generateArticles(openFullscreenViewer, { taskIds = null, includeFooter = true } = {}) {
        const mainContent = document.getElementById('main-content');
        const simQueue = [];   // 待初始化的教学模拟播放器
        const productCatalogQueue = [];   // 待初始化的商品类型卡片目录
        const giftGuideQueue = [];   // 待初始化的新旧礼物领取卡片
        const giftSendGuideQueue = [];   // 待初始化的新旧礼物发送卡片
        const officialStoreGuideQueue = [];   // 待初始化的官网商品购买演示卡片
        const fleetDirectoryQueue = [];   // 待载入 RSI 每日组织快照的舰队目录

        // Collect all task IDs in order from treeData
        const taskOrder = [];
        function collectIds(nodes) {
            nodes.forEach(n => {
                taskOrder.push(n.id);
                if (n.children) collectIds(n.children);
            });
        }
        collectIds(treeData);

        taskOrder.forEach(taskId => {
            if (taskIds && !taskIds.has(taskId)) return;
            const data = taskContent[taskId];
            if (!data) return;

            const section = document.createElement('section');
            section.id = 'section-' + taskId;
            section.className = 'article-card';
            section.dataset.task = taskId;

            const h2 = document.createElement('h2');
            h2.textContent = data.title;
            section.appendChild(h2);

            const body = document.createElement('div');
            body.className = 'article-body';
            let imageIndex = 0;
            let errorGrid = null;

            // Intro paragraph
            if (data.intro) {
                const p = document.createElement('p');
                p.textContent = data.intro;
                body.appendChild(p);
            }

            // 内容片段可为图片、文字、模拟器或独立警告
            if (data.slides && data.slides.length > 0) {
                data.slides.forEach((slide, idx) => {
                    if (slide.type === 'section-overview-cards') {
                        body.appendChild(createSectionOverviewCards(slide));
                        return;
                    }
                    // 常用网站分类卡片：外链统一新标签打开，并注明官方或社区来源
                    if (slide.type === 'website-group') {
                        body.appendChild(createWebsiteGroup(slide));
                        return;
                    }
                    if (slide.type === 'community-rule-cards') {
                        body.appendChild(createCommunityRuleCards(slide));
                        return;
                    }
                    // 官方错误截图与明确标注的模拟弹窗共用一套说明卡片
                    if (slide.type === 'error') {
                        if (!errorGrid) {
                            errorGrid = document.createElement('div');
                            errorGrid.className = 'error-guide-grid';
                            body.appendChild(errorGrid);
                        }
                        errorGrid.appendChild(createErrorGuide(slide));
                        return;
                    }
                    // 教学模拟播放器（可自动演示 + 可交互 + 进度条）
                    if (slide.type === 'sim') {
                        const simHost = document.createElement('div');
                        simHost.className = 'sim-host';
                        body.appendChild(simHost);
                        simQueue.push({ host: simHost, sim: slide.sim });
                        return;
                    }
                    if (slide.type === 'product-catalog') {
                        const catalogHost = document.createElement('div');
                        catalogHost.className = 'sim-host';
                        body.appendChild(catalogHost);
                        productCatalogQueue.push(catalogHost);
                        return;
                    }
                    if (slide.type === 'official-store-guide') {
                        const storeGuideHost = document.createElement('div');
                        storeGuideHost.className = 'sim-host';
                        body.appendChild(storeGuideHost);
                        officialStoreGuideQueue.push(storeGuideHost);
                        return;
                    }
                    if (slide.type === 'gift-guide') {
                        const giftHost = document.createElement('div');
                        giftHost.className = 'sim-host';
                        body.appendChild(giftHost);
                        giftGuideQueue.push(giftHost);
                        return;
                    }
                    if (slide.type === 'gift-send-guide') {
                        const giftSendHost = document.createElement('div');
                        giftSendHost.className = 'sim-host';
                        body.appendChild(giftSendHost);
                        giftSendGuideQueue.push(giftSendHost);
                        return;
                    }
                    if (slide.type === 'fleet-directory') {
                        const fleetHost = document.createElement('div');
                        fleetHost.className = 'sim-host';
                        body.appendChild(fleetHost);
                        fleetDirectoryQueue.push(fleetHost);
                        return;
                    }
                    if (slide.type === 'warning') {
                        const warningDiv = document.createElement('div');
                        warningDiv.className = 'article-text';
                        warningDiv.style.borderLeftColor = '#f44336';
                        warningDiv.innerHTML = '<span class="highlight-red">⚠ ' + slide.text + '</span>';
                        body.appendChild(warningDiv);
                        return;
                    }
                    if (slide.image) {
                        const currentImageIndex = imageIndex++;
                        const imgDiv = document.createElement('div');
                        imgDiv.className = 'article-image';
                        const img = document.createElement('img');
                        img.src = slide.image;
                        img.alt = data.title + ' 截图 ' + (currentImageIndex + 1);
                        img.loading = 'lazy';
                        img.addEventListener('click', (e) => {
                            e.stopPropagation();
                            openFullscreenViewer(taskId, currentImageIndex);
                        });
                        imgDiv.appendChild(img);
                        body.appendChild(imgDiv);
                    }
                    if (slide.text) {
                        const textDiv = document.createElement('div');
                        textDiv.className = 'article-text';
                        textDiv.innerHTML = slide.text;
                        body.appendChild(textDiv);
                    }
                });
            }

            // Action link
            if (data.action && data.action.text && data.action.url) {
                const a = document.createElement('a');
                a.href = data.action.url;
                a.target = '_blank';
                a.className = 'action-link';
                a.textContent = data.action.text;
                body.appendChild(a);
            }

            // 跳转按钮下方的说明（把选择权交给用户）
            if (data.actionNote) {
                const note = document.createElement('div');
                note.className = 'action-note';
                note.textContent = data.actionNote;
                body.appendChild(note);
            }

            // Warnings
            if (data.warnings) {
                data.warnings.forEach(w => {
                    const wDiv = document.createElement('div');
                    wDiv.className = 'article-text';
                    wDiv.style.borderLeftColor = '#f44336';
                    wDiv.innerHTML = '<span class="highlight-red">⚠ ' + w + '</span>';
                    body.appendChild(wDiv);
                });
            }

            section.appendChild(body);
            mainContent.appendChild(section);
        });

        // 根据教程中的模拟标记，创建对应的流程播放器
        simQueue.forEach(item => {
            const cfg = simulatorConfigs[item.sim];
            if (!cfg) return;
            createSimPlayer(item.host, cfg);
        });
        productCatalogQueue.forEach(mountProductCatalog);
        officialStoreGuideQueue.forEach(mountOfficialStoreGuide);
        giftGuideQueue.forEach(mountGiftGuide);
        giftSendGuideQueue.forEach(mountGiftSendGuide);
        fleetDirectoryQueue.forEach(mountFleetDirectory);

        if (includeFooter) {
            appendSiteFooter(mainContent);
            appendSiteFooter(document.getElementById('portal-footer'));
        }
    }

    // =====================================================================
