    // =====================================================================
    // BUILD TREE
    // =====================================================================
    function buildTree(container, nodes, parentPath) {
        nodes.forEach(node => {
            const wrapper = document.createElement('div');
            wrapper.className = 'tree-node';
            
            const content = document.createElement('div');
            content.className = 'tree-node-content';
            content.dataset.taskId = node.id;
            content.dataset.path = (parentPath ? parentPath + ' > ' : '') + node.name;
            
            const hasChildren = node.children && node.children.length > 0;
            const toggle = document.createElement('span');
            toggle.className = 'toggle' + (hasChildren ? '' : '');
            toggle.textContent = hasChildren ? '▶' : '';
            if (hasChildren) toggle.style.visibility = 'visible';
            else toggle.style.visibility = 'hidden';
            content.appendChild(toggle);
            
            const nameSpan = document.createElement('span');
            nameSpan.className = 'node-name';
            nameSpan.textContent = node.name;
            content.appendChild(nameSpan);
            
            wrapper.appendChild(content);
            
            // Click to scroll to section
            content.addEventListener('click', (e) => {
                e.stopPropagation();

                // --- CANCEL SEARCH if clicking a non-highlighted node ---
                if (!content.classList.contains('search-active')) {
                    const si = document.getElementById('search-input');
                    if (si) { si.value = ''; }
                    document.querySelectorAll('.tree-node-content').forEach(el => el.classList.remove('search-active'));
                    searchResults = []; currentSearchIndex = -1;
                }

                // --- PATH HIGHLIGHTING ---
                // Clear all active classes
                document.querySelectorAll('.tree-node-content').forEach(el => el.classList.remove('active', 'active-ancestor'));
                // Get the path from data-path attribute and highlight each node in the path
                const path = content.dataset.path;
                if (path) {
                    const pathParts = path.split(' > ');
                    for (let i = 0; i < pathParts.length; i++) {
                        const partialPath = pathParts.slice(0, i + 1).join(' > ');
                        document.querySelectorAll('.tree-node-content').forEach(el => {
                            if (el.dataset.path === partialPath) {
                                if (i === pathParts.length - 1) el.classList.add('active');
                                else el.classList.add('active-ancestor');
                            }
                        });
                    }
                } else {
                    content.classList.add('active');
                }

                // --- SINGLE BRANCH DISPLAY ---
                // Show only this node's OWN article, not its descendants
                // （模拟演示由可见性驱动：划出可视区域自动暂停，切回来从当前步接着播）
                document.querySelectorAll('.article-card').forEach(card => {
                    card.style.display = card.dataset.task === node.id ? '' : 'none';
                });
                // Scroll to this section
                const section = document.getElementById('section-' + node.id);
                if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });

                // Toggle expand/collapse
                if (hasChildren) {
                    const childContainer = wrapper.querySelector('.tree-children');
                    if (childContainer) {
                        childContainer.classList.toggle('open');
                        toggle.classList.toggle('expanded');
                        toggle.textContent = childContainer.classList.contains('open') ? '▾' : '▶';
                    }
                }
            });
            
            if (hasChildren) {
                const childContainer = document.createElement('div');
                childContainer.className = 'tree-children';
                buildTree(childContainer, node.children, (parentPath ? parentPath + ' > ' : '') + node.name);
                wrapper.appendChild(childContainer);
            }
            
            container.appendChild(wrapper);
        });
    }

    // =====================================================================
    // GENERATE ARTICLES
    // =====================================================================
    function generateArticles() {
        const mainContent = document.getElementById('main-content');
        const simQueue = [];   // 待初始化的教学模拟播放器
        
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
            
            // Intro paragraph
            if (data.intro) {
                const p = document.createElement('p');
                p.textContent = data.intro;
                body.appendChild(p);
            }
            
            // Slides (image-text pairs)
            if (data.slides && data.slides.length > 0) {
                data.slides.forEach((slide, idx) => {
                    // 教学模拟播放器（可自动演示 + 可交互 + 进度条）
                    if (slide.type === 'sim') {
                        const simHost = document.createElement('div');
                        simHost.className = 'sim-host';
                        body.appendChild(simHost);
                        simQueue.push({ host: simHost, sim: slide.sim });
                        return;
                    }
                    if (slide.image) {
                        const imgDiv = document.createElement('div');
                        imgDiv.className = 'article-image';
                        const img = document.createElement('img');
                        img.src = slide.image;
                        img.alt = data.title + ' 截图 ' + (idx + 1);
                        img.loading = 'lazy';
                        img.addEventListener('click', (e) => {
                            e.stopPropagation();
                            openFullscreenViewer(taskId, idx);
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

        // 初始化教学模拟播放器（sims.js / sim-player.js 以 defer 加载，此处已可用）
        simQueue.forEach(item => {
            const cfg = window.SIM_TUTORIALS && window.SIM_TUTORIALS[item.sim];
            if (!cfg || typeof window.createSimPlayer !== 'function') return;
            window.createSimPlayer(item.host, cfg);
        });

        // 页面页脚：Fankit 合规声明区（官方标识 + 免责声明 + 商标声明 + 官网入口）
        // 顶部不放任何声明条，避免干扰浏览；此处字号、间距按"清晰可读、不拥挤"规划
        const siteFooter = document.createElement('footer');
        siteFooter.className = 'site-footer';
        siteFooter.innerHTML =
            // ① 官方「Made by the Community」标识
            '<div class="sf-badge">' +
                '<img src="mtbc-badge.png" alt="Made by the Community">' +
                '<div class="sf-badge-text">' +
                    '<b>MADE BY THE COMMUNITY</b>' +
                    '<span>由社区制作 · 本网站为非官方《星际公民》粉丝网站</span>' +
                    '<em>This is an unofficial Star Citizen Fan Site.</em>' +
                '</div>' +
            '</div>' +
            // ② 免责声明（官方要求原文，中英对照）
            '<div class="sf-section">' +
                '<span class="sf-label">免责声明 / Disclaimer</span>' +
                '<p class="sf-en" id="site-notice">This is an unofficial Star Citizen fan site, not affiliated with the Cloud Imperium group of companies. All content on this site not authored by its host or users are property of their respective owners.</p>' +
                '<p class="sf-cn">本网站为非官方《星际公民》粉丝网站，与 Cloud Imperium 集团旗下公司无任何关联；除站长与用户原创内容外，本站其余内容版权归各自所有者所有。</p>' +
            '</div>' +
            // ③ 商标声明
            '<div class="sf-section">' +
                '<span class="sf-label">商标声明 / Trademarks</span>' +
                '<p class="sf-en">Star Citizen&#174;, Roberts Space Industries&#174; and Cloud Imperium&#174; are registered trademarks of Cloud Imperium Rights LLC.</p>' +
                '<p class="sf-cn">Star Citizen&#174;、Roberts Space Industries&#174; 与 Cloud Imperium&#174; 是 Cloud Imperium Rights LLC 的注册商标。</p>' +
            '</div>' +
            // ④ 官方入口（政策要求：必须提供官网链接）
            '<div class="sf-section sf-link">' +
                '<span class="sf-label">官方入口 / Official Site</span>' +
                '<a href="https://robertsspaceindustries.com" target="_blank" rel="noopener">robertsspaceindustries.com &#8599;</a>' +
            '</div>';
        mainContent.appendChild(siteFooter);
    }

    // =====================================================================
    // ACTIVE SECTION TRACKING
    // =====================================================================
    function setupScrollSpy() {
        const mainContent = document.getElementById('main-content');
        const sections = mainContent.querySelectorAll('.article-card');
        const treeNodes = document.querySelectorAll('.tree-node-content');
        
        const observer = new IntersectionObserver((entries) => {
            entries.forEach(entry => {
                if (entry.isIntersecting) {
                    const taskId = entry.target.dataset.task;
                    treeNodes.forEach(node => {
                        node.classList.toggle('active', node.dataset.taskId === taskId);
                    });
                }
            });
        }, { root: mainContent, threshold: 0.3 });
        
        sections.forEach(s => observer.observe(s));
    }

