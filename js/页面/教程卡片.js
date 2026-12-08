import { treeData, taskContent } from '../数据/教程数据.js';
import { taskCarouselImages } from '../数据/图片数据.js';
import { appendSiteFooter } from './页脚.js';
import { createSimPlayer } from '../模拟/播放器.js';
import { registerFlow } from '../模拟/注册流程.js';
import { packageFlow } from '../模拟/资格包购买.js';
import { localizationFlow } from '../模拟/汉化流程.js';
import { launcherFlow } from '../模拟/认识启动器.js';
import { mountProductCatalog } from '../模拟/商品介绍.js';
import { mountGiftGuide } from '../模拟/礼物领取.js';
import { mountGiftSendGuide } from '../模拟/礼物发送.js';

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

function createMerchantReportCards(slide) {
    const section = document.createElement('section');
    section.className = 'merchant-report-section';
    section.id = 'merchant-report-section-' + (document.querySelectorAll('.merchant-report-section').length + 1);

    const warning = document.createElement('p');
    warning.className = 'merchant-report-warning';
    warning.textContent = slide.warning;
    section.appendChild(warning);

    const search = document.createElement('div');
    search.className = 'merchant-report-search';
    const searchLabel = document.createElement('label');
    searchLabel.className = 'merchant-report-search-label';
    searchLabel.htmlFor = section.id + '-search-input';
    searchLabel.textContent = '快速检索交易反馈';
    const searchRow = document.createElement('div');
    searchRow.className = 'merchant-report-search-row';
    const searchInput = document.createElement('input');
    searchInput.id = searchLabel.htmlFor;
    searchInput.className = 'merchant-report-search-input';
    searchInput.type = 'search';
    searchInput.placeholder = '输入商家名、账号字段或反馈关键词';
    searchInput.autocomplete = 'off';
    searchInput.setAttribute('aria-controls', section.id + '-search-panel');
    searchInput.setAttribute('aria-expanded', 'false');
    const clearSearch = document.createElement('button');
    clearSearch.className = 'merchant-report-search-clear';
    clearSearch.type = 'button';
    clearSearch.textContent = '清除';
    clearSearch.setAttribute('aria-label', '清除交易避雷表搜索');
    searchRow.append(searchInput, clearSearch);

    const searchPanel = document.createElement('div');
    searchPanel.id = section.id + '-search-panel';
    searchPanel.className = 'merchant-report-search-panel';
    searchPanel.setAttribute('role', 'region');
    searchPanel.setAttribute('aria-label', '交易反馈搜索结果');
    searchPanel.hidden = true;
    const searchStatus = document.createElement('p');
    searchStatus.className = 'merchant-report-search-status';
    searchStatus.setAttribute('aria-live', 'polite');
    const searchResults = document.createElement('div');
    searchResults.className = 'merchant-report-search-results';
    searchPanel.append(searchStatus, searchResults);
    search.append(searchLabel, searchRow, searchPanel);

    const grid = document.createElement('div');
    grid.className = 'merchant-report-grid';
    const cardEntries = [];
    slide.reports.forEach((report) => {
        const card = document.createElement('article');
        card.className = 'merchant-report-card';
        card.id = section.id + '-card-' + (cardEntries.length + 1);
        card.tabIndex = -1;
        const heading = document.createElement('div');
        heading.className = 'merchant-report-card-heading';
        const seller = document.createElement('h3');
        seller.textContent = report.seller;
        const badge = document.createElement('span');
        badge.textContent = '社区反馈';
        heading.append(seller, badge);
        const copy = document.createElement('p');
        copy.textContent = report.report;
        card.append(heading, copy);
        if (report.meta && report.meta.length) {
            const meta = document.createElement('div');
            meta.className = 'merchant-report-meta';
            const metaLabel = document.createElement('span');
            metaLabel.className = 'merchant-report-meta-label';
            metaLabel.textContent = '社区玩家反馈 · 账号资料示例';
            meta.appendChild(metaLabel);

            report.meta.forEach((value) => {
                const field = document.createElement('span');
                field.className = 'merchant-report-meta-field';
                field.textContent = value;
                meta.appendChild(field);
            });
            card.appendChild(meta);
        }
        grid.appendChild(card);
        cardEntries.push({
            card,
            seller: report.seller,
            report: report.report,
            searchText: [report.seller, report.report, ...(report.meta || [])].join(' ').toLocaleLowerCase()
        });
    });

    function jumpToEntry(entry) {
        searchPanel.hidden = true;
        searchInput.setAttribute('aria-expanded', 'false');
        searchStatus.textContent = '已定位：' + entry.seller;
        const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        entry.card.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
        entry.card.focus({ preventScroll: true });
        entry.card.classList.remove('is-search-target');
        void entry.card.offsetWidth;
        entry.card.classList.add('is-search-target');
        window.clearTimeout(entry.highlightTimer);
        entry.highlightTimer = window.setTimeout(() => entry.card.classList.remove('is-search-target'), 2200);
    }

    let latestMatches = [];
    function updateSearchResults() {
        const query = searchInput.value.trim().toLocaleLowerCase();
        searchResults.replaceChildren();
        if (!query) {
            searchPanel.hidden = true;
            searchInput.setAttribute('aria-expanded', 'false');
            searchStatus.textContent = '';
            latestMatches = [];
            return;
        }

        latestMatches = cardEntries.filter((entry) => entry.searchText.includes(query));
        searchPanel.hidden = false;
        searchInput.setAttribute('aria-expanded', 'true');
        searchStatus.textContent = latestMatches.length
            ? '找到 ' + latestMatches.length + ' 条反馈，点击结果即可定位到卡片。'
            : '没有找到匹配的商家或反馈。';

        latestMatches.forEach((entry) => {
            const result = document.createElement('button');
            result.type = 'button';
            result.className = 'merchant-report-search-result';
            const resultTitle = document.createElement('strong');
            resultTitle.textContent = entry.seller;
            const resultSummary = document.createElement('span');
            resultSummary.textContent = entry.report;
            result.append(resultTitle, resultSummary);
            result.addEventListener('click', () => jumpToEntry(entry));
            searchResults.appendChild(result);
        });
    }

    searchInput.addEventListener('input', updateSearchResults);
    searchInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' && latestMatches.length) {
            event.preventDefault();
            jumpToEntry(latestMatches[0]);
        } else if (event.key === 'Escape' && !searchPanel.hidden) {
            searchPanel.hidden = true;
            searchInput.setAttribute('aria-expanded', 'false');
        }
    });
    clearSearch.addEventListener('click', () => {
        searchInput.value = '';
        updateSearchResults();
        searchInput.focus();
    });

    section.append(search, grid);

    const note = document.createElement('p');
    note.className = 'merchant-report-note';
    note.textContent = slide.note;
    section.appendChild(note);

    const official = document.createElement('aside');
    official.className = 'merchant-report-official';
    const officialText = document.createElement('p');
    officialText.textContent = slide.officialText;
    const source = document.createElement('a');
    source.href = slide.sourceUrl;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    source.textContent = 'RSI 官方说明：' + slide.sourceLabel + ' ↗';
    official.append(officialText, source);
    section.appendChild(official);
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

// GENERATE ARTICLES
    // =====================================================================
    export function generateArticles(openFullscreenViewer) {
        const mainContent = document.getElementById('main-content');
        const simQueue = [];   // 待初始化的教学模拟播放器
        const productCatalogQueue = [];   // 待初始化的商品类型卡片目录
        const giftGuideQueue = [];   // 待初始化的新旧礼物领取卡片
        const giftSendGuideQueue = [];   // 待初始化的新旧礼物发送卡片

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
                    // 常用网站分类卡片：外链统一新标签打开，并注明官方或社区来源
                    if (slide.type === 'website-group') {
                        body.appendChild(createWebsiteGroup(slide));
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
                    if (slide.type === 'merchant-report-cards') {
                        body.appendChild(createMerchantReportCards(slide));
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
        giftGuideQueue.forEach(mountGiftGuide);
        giftSendGuideQueue.forEach(mountGiftSendGuide);

        appendSiteFooter(mainContent);
    }

    // =====================================================================
