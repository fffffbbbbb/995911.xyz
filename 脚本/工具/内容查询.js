import { taskContent } from '../数据/教程数据.js?v=avif-assets-1';

function createLookupFrame(container, options) {
    const frame = document.createElement('section');
    frame.className = 'tool-query';

    const intro = document.createElement('p');
    intro.className = 'tool-query-intro';
    intro.textContent = options.intro;
    frame.appendChild(intro);

    if (options.notice) {
        const notice = document.createElement('p');
        notice.className = 'tool-query-notice';
        notice.textContent = options.notice;
        frame.appendChild(notice);
    }

    const searchLabel = document.createElement('label');
    searchLabel.className = 'tool-query-label';
    searchLabel.textContent = options.label;
    const search = document.createElement('input');
    search.className = 'tool-query-input';
    search.type = 'search';
    search.placeholder = options.placeholder;
    search.autocomplete = 'off';
    search.setAttribute('aria-label', options.label);
    searchLabel.appendChild(search);
    frame.appendChild(searchLabel);

    const status = document.createElement('p');
    status.className = 'tool-query-status';
    status.setAttribute('aria-live', 'polite');
    frame.appendChild(status);

    const results = document.createElement('div');
    results.className = 'tool-query-results';
    frame.appendChild(results);

    function render() {
        const term = search.value.trim().toLocaleLowerCase();
        const matches = options.items.filter((item) => !term || options.searchText(item).toLocaleLowerCase().includes(term));
        status.textContent = term
            ? `找到 ${matches.length} 项。`
            : `共 ${matches.length} 项，可输入关键词筛选。`;
        results.replaceChildren();

        if (!matches.length) {
            const empty = document.createElement('p');
            empty.className = 'tool-query-empty';
            empty.textContent = '没有找到匹配内容，试试错误码、症状或网站名称。';
            results.appendChild(empty);
            return;
        }
        matches.forEach((item) => results.appendChild(options.renderItem(item)));
    }

    search.addEventListener('input', render);
    container.replaceChildren(frame);
    render();
    search.focus({ preventScroll: true });
}

function createErrorCard(error) {
    const card = document.createElement('article');
    card.className = 'tool-query-card';

    const header = document.createElement('div');
    header.className = 'tool-query-card-heading';
    const code = document.createElement('code');
    code.className = 'tool-query-code';
    code.textContent = error.code;
    const headingText = document.createElement('div');
    const product = document.createElement('span');
    product.className = 'tool-query-category';
    product.textContent = error.product;
    const title = document.createElement('h3');
    title.textContent = error.title;
    headingText.append(product, title);
    header.append(code, headingText);
    card.appendChild(header);

    const cause = document.createElement('p');
    cause.className = 'tool-query-copy';
    cause.textContent = error.cause;
    card.appendChild(cause);

    const guide = document.createElement('section');
    guide.className = 'tool-query-details';
    guide.setAttribute('aria-label', '报错示意与排查步骤');
    const guideTitle = document.createElement('h4');
    guideTitle.className = 'tool-query-details-title';
    guideTitle.textContent = '报错示意与排查步骤';
    guide.appendChild(guideTitle);

    const evidence = document.createElement('div');
    evidence.className = 'tool-query-evidence';
    const evidenceLabel = document.createElement('span');
    evidenceLabel.className = 'tool-query-evidence-label' + (error.image ? ' is-official' : ' is-simulated');
    evidenceLabel.textContent = error.image ? 'RSI 官方截图' : '模拟示意 · 非实拍';
    evidence.appendChild(evidenceLabel);
    if (error.image) {
        const image = document.createElement('img');
        image.src = error.image;
        image.alt = error.imageAlt || (error.code + ' 报错截图');
        image.loading = 'lazy';
        evidence.appendChild(image);
    } else {
        const mock = document.createElement('div');
        mock.className = 'tool-query-mock';
        const mockTitle = document.createElement('strong');
        mockTitle.textContent = error.dialogTitle || ('Star Citizen — Error ' + error.code);
        const mockMessage = document.createElement('p');
        mockMessage.textContent = error.dialogMessage || 'An error occurred. Please check the RSI support article for troubleshooting steps.';
        const mockButton = document.createElement('span');
        mockButton.textContent = 'OK';
        mock.append(mockTitle, mockMessage, mockButton);
        evidence.appendChild(mock);
    }
    guide.appendChild(evidence);

    const actions = document.createElement('ul');
    actions.className = 'tool-query-actions';
    error.actions.forEach((action) => {
        const item = document.createElement('li');
        item.textContent = action;
        actions.appendChild(item);
    });
    guide.appendChild(actions);
    card.appendChild(guide);

    const source = document.createElement('a');
    source.className = 'tool-query-link';
    source.href = error.sourceUrl;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    source.textContent = '查看 RSI 来源：' + error.sourceLabel + ' ↗';
    card.appendChild(source);
    (error.additionalSources || []).forEach((entry) => {
        const extraSource = document.createElement('a');
        extraSource.className = 'tool-query-link';
        extraSource.href = entry.url;
        extraSource.target = '_blank';
        extraSource.rel = 'noopener noreferrer';
        extraSource.textContent = '查看来源：' + entry.label + ' ↗';
        card.appendChild(extraSource);
    });
    return card;
}

function createWebsiteCard(entry) {
    const card = document.createElement('article');
    card.className = 'tool-query-card tool-query-website';

    const heading = document.createElement('div');
    heading.className = 'tool-query-website-heading';
    const category = document.createElement('span');
    category.className = 'tool-query-category';
    category.textContent = entry.category;
    const kind = document.createElement('span');
    kind.className = 'tool-query-kind' + (entry.site.kind === 'official' ? ' is-official' : '');
    kind.textContent = entry.site.kind === 'official' ? 'RSI 官方' : '社区工具';
    heading.append(category, kind);
    card.appendChild(heading);

    const name = document.createElement('a');
    name.className = 'tool-query-site-name';
    name.href = entry.site.url;
    name.target = '_blank';
    name.rel = 'noopener noreferrer';
    name.textContent = entry.site.name;
    card.appendChild(name);

    const description = document.createElement('p');
    description.className = 'tool-query-copy';
    description.textContent = entry.site.description;
    card.appendChild(description);
    if (entry.site.note) {
        const note = document.createElement('p');
        note.className = 'tool-query-note';
        note.textContent = entry.site.note;
        card.appendChild(note);
    }
    return card;
}

function createMerchantReportCard(report, index) {
    const card = document.createElement('article');
    card.className = 'merchant-report-card';
    card.id = 'merchant-report-tool-card-' + (index + 1);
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

    if (report.meta?.length) {
        const meta = document.createElement('div');
        meta.className = 'merchant-report-meta';
        const metaLabel = document.createElement('span');
        metaLabel.className = 'merchant-report-meta-label';
        metaLabel.textContent = '社区玩家反馈';
        meta.appendChild(metaLabel);
        report.meta.forEach((value) => {
            const field = document.createElement('span');
            field.className = 'merchant-report-meta-field';
            field.textContent = value;
            meta.appendChild(field);
        });
        card.appendChild(meta);
    }
    return card;
}

function createMerchantReportLookup(container) {
    const data = taskContent['交易避雷表'];
    const slide = data.slides.find((item) => item.type === 'merchant-report-cards');
    if (!slide) return;

    const section = document.createElement('section');
    section.className = 'merchant-report-section';
    const warning = document.createElement('p');
    warning.className = 'merchant-report-warning';
    warning.textContent = slide.warning;

    const search = document.createElement('div');
    search.className = 'merchant-report-search';
    const searchLabel = document.createElement('label');
    searchLabel.className = 'merchant-report-search-label';
    searchLabel.htmlFor = 'merchant-report-tool-search-input';
    searchLabel.textContent = '快速检索交易反馈';
    const searchRow = document.createElement('div');
    searchRow.className = 'merchant-report-search-row';
    const searchInput = document.createElement('input');
    searchInput.id = searchLabel.htmlFor;
    searchInput.className = 'merchant-report-search-input';
    searchInput.type = 'search';
    searchInput.placeholder = '输入商家名、账号字段或反馈关键词';
    searchInput.autocomplete = 'off';
    searchInput.setAttribute('aria-controls', 'merchant-report-tool-search-panel');
    searchInput.setAttribute('aria-expanded', 'false');
    const clearSearch = document.createElement('button');
    clearSearch.className = 'merchant-report-search-clear';
    clearSearch.type = 'button';
    clearSearch.textContent = '清除';
    clearSearch.setAttribute('aria-label', '清除交易避雷表搜索');
    searchRow.append(searchInput, clearSearch);

    const searchPanel = document.createElement('div');
    searchPanel.id = 'merchant-report-tool-search-panel';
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
    const entries = slide.reports.map((report, index) => {
        const card = createMerchantReportCard(report, index);
        grid.appendChild(card);
        return {
            card,
            seller: report.seller,
            report: report.report,
            searchText: [report.seller, report.report, ...(report.meta || [])].join(' ').toLocaleLowerCase()
        };
    });

    function jumpToEntry(entry) {
        searchPanel.hidden = true;
        searchInput.setAttribute('aria-expanded', 'false');
        searchStatus.textContent = '已定位：' + entry.seller;
        entry.card.scrollIntoView({ behavior: 'smooth', block: 'center' });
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

        latestMatches = entries.filter((entry) => entry.searchText.includes(query));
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

    section.append(warning, search, grid);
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

    container.replaceChildren(section);
    searchInput.focus({ preventScroll: true });
}

export function openErrorCodeLookup(container) {
    const data = taskContent['常见错误码'];
    const notice = data.slides.find((slide) => slide.type === 'warning')?.text;
    const errors = data.slides.filter((slide) => slide.type === 'error');
    createLookupFrame(container, {
        intro: '输入错误码或症状，快速筛选原因、报错示意和建议排查步骤。',
        notice,
        label: '错误码或症状',
        placeholder: '例如：10002、登录失败、连接中断',
        items: errors,
        searchText: (error) => [error.code, error.product, error.title, error.cause, ...error.actions].join(' '),
        renderItem: createErrorCard
    });
}

export function openWebsiteLookup(container) {
    const data = taskContent['常用网站'];
    const entries = data.slides
        .filter((slide) => slide.type === 'website-group')
        .flatMap((group) => group.sites.map((site) => ({ category: group.title, site })));
    createLookupFrame(container, {
        intro: '按网站名称、用途或关键词筛选；RSI 官方入口与社区工具会分别标注。',
        label: '搜索网站或用途',
        placeholder: '例如：舰船配置、蓝图、贸易、官方支持',
        items: entries,
        searchText: (entry) => [entry.category, entry.site.name, entry.site.url, entry.site.description, entry.site.note].join(' '),
        renderItem: createWebsiteCard
    });
}

export function openMerchantReportLookup(container) {
    createMerchantReportLookup(container);
}
