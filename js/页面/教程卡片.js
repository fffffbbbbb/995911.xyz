import { treeData, taskContent } from '../数据/教程数据.js';
import { taskCarouselImages } from '../数据/图片数据.js';
import { appendSiteFooter } from './页脚.js';
import { createSimPlayer } from '../模拟/播放器.js';
import { registerFlow } from '../模拟/注册流程.js';
import { packageFlow } from '../模拟/资格包购买.js';

const simulatorConfigs = { register: registerFlow, package: packageFlow };

// GENERATE ARTICLES
    // =====================================================================
    export function generateArticles(openFullscreenViewer) {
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

        // 根据教程中的模拟标记，创建对应的流程播放器
        simQueue.forEach(item => {
            const cfg = simulatorConfigs[item.sim];
            if (!cfg) return;
            createSimPlayer(item.host, cfg);
        });

        appendSiteFooter(mainContent);
    }

    // =====================================================================
