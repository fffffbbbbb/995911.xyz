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

    let displayLimit = Number.isFinite(options.maxResults) ? options.maxResults : Infinity;

    function render(keepLimit = false) {
        if (!keepLimit) displayLimit = Number.isFinite(options.maxResults) ? options.maxResults : Infinity;
        const term = search.value.trim().toLocaleLowerCase();
        let matches = options.items.filter((item) => {
            if (!term && options.showOnEmpty && !options.showOnEmpty(item)) return false;
            return !term || options.searchText(item).toLocaleLowerCase().includes(term);
        });
        if (options.sortMatches) matches = options.sortMatches(matches, term);
        status.textContent = options.statusText
            ? options.statusText(matches, term)
            : term
                ? `找到 ${matches.length} 项。`
                : `共 ${matches.length} 项，可输入关键词筛选。`;
        results.replaceChildren();

        if (!matches.length) {
            const empty = document.createElement('p');
            empty.className = 'tool-query-empty';
            empty.textContent = options.emptyText || '没有找到匹配内容，试试错误码、症状或网站名称。';
            results.appendChild(empty);
            return;
        }
        matches.slice(0, displayLimit).forEach((item) => results.appendChild(options.renderItem(item, term)));
        if (matches.length > displayLimit) {
            const more = document.createElement('button');
            more.type = 'button';
            more.className = 'tool-query-more';
            more.textContent = `继续显示（${Math.min(displayLimit, matches.length)} / ${matches.length}）`;
            more.addEventListener('click', () => {
                displayLimit += options.pageSize || options.maxResults || 30;
                render(true);
            });
            results.appendChild(more);
        }
    }

    search.addEventListener('input', () => render());
    container.replaceChildren(frame);
    render();
    search.focus({ preventScroll: true });
    return { refresh: () => render(), search, frame };
}

function errorReportMatches(report, term) {
    if (!term) return true;
    return [Array.isArray(report.codes) ? report.codes.join(' ') : '', report.title, report.titleOriginal,
        report.symptom, report.cause, report.resolution, report.caution, report.topic, report.version,
        report.status, report.source, report.id, report.reportedAt]
        .join(' ').toLocaleLowerCase().includes(term);
}

function createErrorCard(error, term = '') {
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

    const visibleReports = (error.relatedReports || []).filter((report) => errorReportMatches(report, term));
    if (visibleReports.length) {
        const related = document.createElement('details');
        related.className = 'tool-query-related';
        const relatedSummary = document.createElement('summary');
        const reportLimit = term ? 12 : 4;
        relatedSummary.textContent = `问题库补充 · ${visibleReports.length} 条相关记录${visibleReports.length > reportLimit ? `，先显示 ${reportLimit} 条` : ''}`;
        related.appendChild(relatedSummary);
        const relatedList = document.createElement('div');
        relatedList.className = 'tool-query-related-list';
        related.appendChild(relatedList);
        let populated = false;
        const populateRelated = () => {
            if (populated) return;
            populated = true;
            visibleReports.slice(0, reportLimit).forEach((report) => relatedList.appendChild(createErrorReportCard(report)));
        };
        related.addEventListener('toggle', () => { if (related.open) populateRelated(); });
        if (term) {
            related.open = true;
            populateRelated();
        }
        card.appendChild(related);
    }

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

function createErrorReportCard(report) {
    const card = document.createElement('article');
    card.className = 'tool-query-report-card';

    const heading = document.createElement('div');
    heading.className = 'tool-query-report-heading';
    const sourceType = document.createElement('span');
    const sourceLabels = {
        issue_council: 'Issue Council 记录',
        spectrum: 'Spectrum 社区记录',
        support: 'RSI 支持资料',
        tieba: '贴吧玩家记录'
    };
    sourceType.className = 'tool-query-report-source'
        + (report.kind === 'issue_council' ? ' is-council' : '')
        + (report.kind === 'support' ? ' is-support' : '');
    sourceType.textContent = sourceLabels[report.kind] || report.source || '问题库记录';
    const date = document.createElement('time');
    date.textContent = report.dateLabel || report.reportedAt || '日期未标注';
    heading.append(sourceType, date);
    card.appendChild(heading);

    const title = document.createElement('h4');
    title.textContent = report.title;
    card.appendChild(title);

    const metadata = [report.topic];
    const priorityNames = ['灾难级', '严重', '中等', '轻微'];
    if (Number.isInteger(report.priority) && priorityNames[report.priority]) {
        metadata.push(`P${report.priority} ${priorityNames[report.priority]}`);
    }
    if (['已修复', '已确认', '待确认', '调查中', '官方指南'].includes(report.status)) metadata.push(report.status);
    else if (/^社区([A-Z])$/.test(report.status || '')) metadata.push(`源状态 ${report.status.slice(-1)}`);
    if (report.version) metadata.push(report.version);
    if (Number.isFinite(report.votes) && report.votes > 0) metadata.push(`投票 ${report.votes}`);
    if (Number.isFinite(report.reproduced) && Number.isFinite(report.notReproduced)) {
        metadata.push(`复现 ${report.reproduced} / 未复现 ${report.notReproduced}`);
    }
    if (metadata.some(Boolean)) {
        const meta = document.createElement('p');
        meta.className = 'tool-query-report-meta';
        meta.textContent = metadata.filter(Boolean).join(' · ');
        card.appendChild(meta);
    }

    const addReportField = (label, value, fallback) => {
        const field = document.createElement('p');
        field.className = 'tool-query-report-copy' + (value ? '' : ' is-missing');
        const fieldLabel = document.createElement('strong');
        fieldLabel.textContent = label;
        field.append(fieldLabel, document.createTextNode(' '));
        field.append(document.createTextNode(value || fallback));
        card.appendChild(field);
    };
    addReportField('现象', report.symptom, '问题库未提供现象说明。');
    addReportField('原因', report.cause, '问题库未记录原因，不能据此推断根因。');
    addReportField('处理记录', report.resolution, '问题库未记录具体处理方案。');

    if (report.caution) {
        const caution = document.createElement('p');
        caution.className = 'tool-query-report-caution';
        caution.textContent = report.caution;
        card.appendChild(caution);
    }

    const source = document.createElement('a');
    source.className = 'tool-query-link';
    source.href = report.url;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    source.textContent = report.kind === 'support' ? '查看 RSI 原始资料 ↗' : '查看原始记录 ↗';
    card.appendChild(source);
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

export async function openErrorCodeLookup(container) {
    const data = taskContent['常见错误码'];
    const notice = data.slides.find((slide) => slide.type === 'warning')?.text;
    const errors = data.slides.filter((slide) => slide.type === 'error');

    const officialItems = errors.map((error) => ({ queryKind: 'official', value: { ...error, relatedReports: [] } }));
    let problemBankState = { loaded: false, failed: false, total: 0, attached: 0, standalone: 0 };
    const lookupOptions = {
        intro: '输入错误码或报错现象，优先查看内置错误码说明，并搜索问题库中的原因与处理记录。',
        notice: `${notice || ''} 正在载入本地问题库索引，内置错误码可以先行查询。`.trim(),
        label: '错误码或症状',
        placeholder: '例如：10002、41070、登录失败、无法进入量子航行',
        emptyText: '没有找到匹配的错误码说明或问题记录。可以试试错误码、飞船名或更短的现象关键词。',
        items: officialItems,
        showOnEmpty: (item) => item.queryKind === 'official',
        maxResults: 24,
        pageSize: 24,
        searchText: (item) => {
            if (item.queryKind === 'report') return [item.value.codes?.join(' '), item.value.title,
                item.value.titleOriginal, item.value.symptom, item.value.cause, item.value.resolution,
                item.value.topic, item.value.version, item.value.status, item.value.source,
                item.value.id, item.value.reportedAt].join(' ');
            const error = item.value;
            return [error.code, error.product, error.title, error.cause, ...error.actions,
                ...error.relatedReports.flatMap((report) => [report.codes?.join(' '), report.title,
                    report.titleOriginal, report.symptom, report.cause, report.resolution, report.topic,
                    report.version, report.status, report.source, report.id, report.reportedAt])]
                .join(' ');
        },
        statusText: (matches, term) => {
            const officialCount = matches.filter((item) => item.queryKind === 'official').length;
            const standaloneCount = matches.filter((item) => item.queryKind === 'report').length;
            const attachedCount = new Set(matches.filter((item) => item.queryKind === 'official')
                .flatMap((item) => item.value.relatedReports.filter((report) => errorReportMatches(report, term))
                    .map((report) => report.id))).size;
            if (problemBankState.failed) {
                return term
                    ? `问题库暂时无法载入，当前匹配 ${officialCount} 个内置错误码条目。`
                    : `共 ${officialCount} 个内置错误码条目，问题库暂时无法载入。`;
            }
            if (!problemBankState.loaded) {
                return term
                    ? `当前匹配 ${officialCount} 个内置错误码条目，完整问题库索引仍在载入。`
                    : `共 ${officialCount} 个内置错误码条目，问题库索引载入中…`;
            }
            if (!term) {
                return `共 ${officialCount} 个内置错误码 · 问题库 ${problemBankState.total} 条已接入，${problemBankState.attached} 条按错误码关联，${problemBankState.standalone} 条可按症状搜索。`;
            }
            return `匹配 ${officialCount} 个错误码条目，覆盖 ${attachedCount + standaloneCount} 条问题库记录。`;
        },
        sortMatches: (matches) => [
            ...matches.filter((item) => item.queryKind === 'official'),
            ...matches.filter((item) => item.queryKind === 'report').sort((left, right) => {
                const a = left.value; const b = right.value;
                return (a.priority ?? 9) - (b.priority ?? 9)
                    || (b.votes ?? 0) - (a.votes ?? 0)
                    || String(b.reportedAt || '').localeCompare(String(a.reportedAt || ''));
            })
        ],
        renderItem: (item, term) => item.queryKind === 'report'
            ? createErrorReportCard(item.value)
            : createErrorCard(item.value, term)
    };
    const lookup = createLookupFrame(container, lookupOptions);

    let curatedData = { records: [] };
    let bankData = { records: [], snapshotDate: '', translationNote: '' };
    const [curatedResult, bankResult] = await Promise.allSettled([
        import('../数据/错误码社区补充.js?v=error-bank-full-20261220-1'),
        fetch('/脚本/数据/错误码问题库.json?v=error-bank-2026-12-20-2', { cache: 'force-cache' })
            .then((response) => {
                if (!response.ok) throw new Error(`问题库读取失败（HTTP ${response.status}）`);
                return response.json();
            })
    ]);
    if (!container.isConnected) return;
    if (curatedResult.status === 'fulfilled') curatedData = curatedResult.value;
    else console.warn('精选错误码补充记录载入失败', curatedResult.reason);
    const bankLoaded = bankResult.status === 'fulfilled' && Array.isArray(bankResult.value.records);
    if (bankLoaded) bankData = bankResult.value;
    else console.warn('错误码问题库载入失败', bankResult.status === 'rejected' ? bankResult.reason : '记录格式不正确');

    const uniqueRecords = new Map();
    [...(bankData.records || []), ...(curatedData.records || [])].forEach((report) => {
        const key = String(report.url || report.id || '').trim().replace(/\/+$/, '').toLocaleLowerCase();
        if (!key) return;
        uniqueRecords.set(key, uniqueRecords.has(key)
            ? { ...uniqueRecords.get(key), ...report }
            : report);
    });
    const records = [...uniqueRecords.values()];
    records.sort((a, b) => (a.priority ?? 9) - (b.priority ?? 9)
        || (b.votes ?? 0) - (a.votes ?? 0)
        || String(b.reportedAt || '').localeCompare(String(a.reportedAt || '')));

    const errorForCode = new Map();
    const wildcardErrorCodes = [];
    errors.forEach((error) => {
        const codeLabel = String(error.code);
        (codeLabel.match(/\d{3,10}/g) || []).forEach((code) => {
            if (!errorForCode.has(code)) errorForCode.set(code, error.code);
        });
        for (const range of codeLabel.matchAll(/(\d{3,10})\s*[–—-]\s*(\d{3,10})/g)) {
            const start = Number(range[1]);
            const end = Number(range[2]);
            if (end >= start && end - start <= 50) {
                for (let code = start; code <= end; code++) {
                    if (!errorForCode.has(String(code))) errorForCode.set(String(code), error.code);
                }
            }
        }
        if (/\b50XX\b/i.test(codeLabel)) wildcardErrorCodes.push(error.code);
    });
    const reportsByError = new Map(errors.map((error) => [error.code, []]));
    const standaloneReports = [];
    records.forEach((report) => {
        const reportCodes = (report.codes || []).map(String);
        const matchingErrorCode = reportCodes.find((code) => errorForCode.has(code));
        const matchingError = matchingErrorCode
            ? errorForCode.get(matchingErrorCode)
            : wildcardErrorCodes.length && reportCodes.some((code) => /^50\d{2}$/.test(code))
                ? wildcardErrorCodes[0]
                : null;
        if (matchingError) reportsByError.get(matchingError).push(report);
        else standaloneReports.push(report);
    });
    const attachedCount = records.length - standaloneReports.length;
    problemBankState = {
        loaded: bankLoaded,
        failed: !bankLoaded,
        total: records.length,
        attached: attachedCount,
        standalone: standaloneReports.length
    };

    lookupOptions.items = [
        ...errors.map((error) => ({
            queryKind: 'official',
            value: { ...error, relatedReports: reportsByError.get(error.code) || [] }
        })),
        ...standaloneReports.map((report) => ({ queryKind: 'report', value: report }))
    ];
    lookupOptions.notice = [notice, bankData.translationNote,
        '问题库包含历史版本与玩家个案，中文为机器翻译整理；请查看版本、状态和原始来源，不作为 RSI 官方结论。']
        .filter(Boolean).join(' ');
    const noticeElement = lookup.frame.querySelector('.tool-query-notice');
    if (noticeElement) noticeElement.textContent = lookupOptions.notice;
    lookup.refresh();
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
