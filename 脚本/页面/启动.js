import { treeData } from '../数据/教程数据.js?v=avif-assets-1';
import { initTree } from './导航树.js?v=avif-assets-1';
import { generateArticles } from './教程卡片.js?v=product-images-2';
import { initScrollSpy } from './滚动联动.js';
import { initSearch } from './搜索.js?v=avif-assets-1';
import { initImageViewer } from './图片查看器.js?v=avif-preview-2';
import { initTooltips } from './提示框.js';
import { initToolModal } from '../工具/弹窗.js?v=4b362bf-110';
import { initToolMenu } from '../工具/工具菜单.js?v=merchant-calculator-2';
import { initServerStatus } from '../状态/服务器状态.js?v=loading-animation-2';
import { initFunding } from '../状态/众筹数据.js?v=loading-animation-2';
import { initFestivalCountdown } from '../状态/节日倒计时.js?v=loading-animation-2';
import { initStars } from '../效果/星空.js';
import { initMeteors } from '../效果/流星.js';
import { initMusic } from '../效果/背景音乐.js';

function startPage() {
    const clearSearch = initSearch();
    initTree(clearSearch);
    const openImageViewer = initImageViewer();
    generateArticles(openImageViewer);
    initScrollSpy();
    initToolModal();
    initToolMenu();
    initStars();
    initMeteors();
    initServerStatus();
    initFunding();
    initFestivalCountdown();
    initMusic();
    initTooltips();

    const rootNode = treeData[0];
    if (!rootNode) return;
    document.querySelectorAll('.article-card').forEach((card) => {
        card.style.display = card.dataset.task === rootNode.id ? '' : 'none';
    });
    const rootContent = document.querySelector('.tree-node-content');
    rootContent?.classList.add('active');
    const rootToggle = rootContent?.querySelector('.toggle');
    const rootChildren = rootContent?.closest('.tree-node')?.querySelector('.tree-children');
    if (rootChildren) {
        rootChildren.classList.add('open');
        if (rootToggle) {
            rootToggle.classList.add('expanded');
            rootToggle.textContent = '▾';
        }
    }
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startPage, { once: true });
} else {
    startPage();
}
