    // INIT
    // =====================================================================
    // =====================================================================
    document.addEventListener('DOMContentLoaded', () => {
        buildTree(document.getElementById('tree-container'), treeData, '');
        generateArticles();
        setupScrollSpy();
        createStars();
        scheduleShootingStars();
        scheduleServerUpdate();
        updateFundingStats();
        setInterval(() => {
            const delay = Math.floor(Math.random() * 120000) + 600000;
            setTimeout(updateFundingStats, delay);
        }, 600000);
        setTimeout(updateFestivalCountdown, 500);

        // Default: show only root node's own card
        if (treeData.length > 0) {
            const rootNode = treeData[0];
            document.querySelectorAll('.article-card').forEach(card => {
                card.style.display = card.dataset.task === rootNode.id ? '' : 'none';
            });
            // Simulate click on root node to highlight it
            const rootContent = document.querySelector('.tree-node-content');
            if (rootContent) {
                rootContent.classList.add('active');
                // Expand root's children
                const rootToggle = rootContent.querySelector('.toggle');
                const rootChildren = rootContent.closest('.tree-node')?.querySelector('.tree-children');
                if (rootChildren) { rootChildren.classList.add('open'); if (rootToggle) { rootToggle.classList.add('expanded'); rootToggle.textContent = '▾'; } }
            }
        }

        // Merge floating tooltip into same DOMContentLoaded
        const ft = document.getElementById('floating-tip');
        if (ft) {
            function showFt(el, text) {
                if (!text) return;
                ft.textContent = text; ft.style.display = 'block';
                const rect = el.getBoundingClientRect();
                const below = rect.bottom + 8;
                if (below + ft.offsetHeight > window.innerHeight) {
                    ft.style.bottom = (window.innerHeight - rect.top + 8) + 'px'; ft.style.top = 'auto';
                } else { ft.style.top = below + 'px'; ft.style.bottom = 'auto'; }
                ft.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - ft.offsetWidth - 8)) + 'px';
            }
            document.addEventListener('mouseover', (e) => {
                const el = e.target.closest('[data-tooltip]');
                if (el) showFt(el, el.getAttribute('data-tooltip'));
            });
            document.addEventListener('mouseout', (e) => {
                if (e.target.closest('[data-tooltip]')) ft.style.display = 'none';
            });
            const fp = document.getElementById('festival-btn');
            if (fp) {
                fp.addEventListener('mouseenter', () => showFt(fp, fp.getAttribute('data-tip')));
                fp.addEventListener('mouseleave', () => { ft.style.display = 'none'; });
            }
        }

        // Music toggle
        document.getElementById('music-control')?.addEventListener('click', (e) => {
            e.stopPropagation();
            toggleSyntheticMusic();
        });
    });

    // Global refresh functions for tool modals
    window.runWbccuRefresh = async function() {
        const modalBody = document.getElementById('modal-body');
        if (!modalBody) return;
        modalBody.innerHTML = '<div class="tool-loading">查询中…</div>';
        const rl = checkWbccuRateLimit();
        if (!rl.ok) { modalBody.innerHTML = '<div class="tool-error">频率限制，请 ' + rl.waitSec + ' 秒后再试</div>'; return; }
        try {
            const proxyResp = await fetch('/api/wbccu', { method: 'POST' });
            if (!proxyResp.ok) throw new Error(await readApiError(proxyResp, 'RSI 服务器暂时不可用'));
            const pd = await proxyResp.json();
            if (pd?.error) throw new Error(pd.error);
            let shipsData = pd?.[0]?.data?.to?.ships || pd?.data?.to?.ships || pd?.ships;
            if (!shipsData) throw new Error('RSI 查询失败');
            const filtered = shipsData.filter(s => new Set(s.skus.map(x => x.price)).size >= 2);
            let out = ['======= WBCCU 价格查询结果 =======', ''];
            const fmt = filtered.map(s => {
                const p = [...new Set(s.skus.map(x => Math.floor(x.price / 100)))];
                return { name: shipIdToNameMap[s.id] || 'ID-' + s.id, p1: p[0] || 0, p2: p[1] || 0 };
            }).sort((a,b) => a.p2 - b.p2);
            if (!fmt.length) out.push('当前没有 WBCCU 数据');
            else for (const x of fmt) out.push(x.name + '  >  $' + x.p2 + ' -> $' + x.p1 + '  省 $' + (x.p2 - x.p1));
            out.push('', '共 ' + fmt.length + ' 条 WBCCU 方案', '数据来源: RSI API');
            modalBody.innerHTML = '<pre class="tool-result-out">' + out.join('\n') + '</pre><div style="text-align:center;margin-top:12px;"><button class="tool-refresh-btn" onclick="runWbccuRefresh()">🔄 刷新</button></div>';
        } catch (e) {
            setToolMessage(modalBody, 'tool-error', '[错误] ' + e.message);
        }
    };

    window.refreshExchangeRates = async function() {
        const modalBody = document.getElementById('modal-body');
        if (!modalBody) return;
        modalBody.innerHTML = '<div class="tool-loading">查询中…</div>';
        const now = Date.now();
        if (!window._exchangeRateLimit) window._exchangeRateLimit = [];
        window._exchangeRateLimit = window._exchangeRateLimit.filter(t => now - t < 60000);
        if (window._exchangeRateLimit.length >= 60) {
            modalBody.innerHTML = '<div class="tool-error">频率限制，请稍后再试</div>'; return;
        }
        window._exchangeRateLimit.push(now);
        try {
            if (location.protocol === 'file:') throw new Error('请部署后使用');
            const resp = await fetchWithTimeout('/api/boc-rates', {}, 20000);
            if (!resp.ok) throw new Error('无法获取汇率数据');
            const rawHtml = await resp.text();
            let rates = {};
            for (const ccy of exchangeCurrencies) {
                const sr = new RegExp('<td>' + ccy + '</td>\\s*<td>([\\d.]+)</td>\\s*<td>[\\d.]+</td>\\s*<td>([\\d.]+)</td>', 'i');
                const br = new RegExp('<td>' + ccy + '</td>\\s*<td>([\\d.]+)</td>\\s*<td>[\\d.]+</td>\\s*<td>[\\d.]+</td>\\s*<td>([\\d.]+)</td>', 'i');
                const sm = rawHtml.match(sr); const bm = rawHtml.match(br);
                if (sm && bm) rates[ccy] = { buy: parseFloat(bm[1]), sell: parseFloat(sm[2]) };
            }
            showExchangeRates(rates, modalBody);
        } catch (e) {
            setToolMessage(modalBody, 'tool-error', '[错误] ' + e.message);
        }
    };
