import { treeData, taskContent } from '../数据/教程数据.js?v=avif-assets-1';
import { initTree, navigateToTask } from './导航树.js?v=avif-assets-1';
import { generateArticles } from './教程卡片.js?v=product-images-2';
import { initPortalHome } from './首页门户.js?v=live-snapshot-11';
import { initScrollSpy } from './滚动联动.js';
import { initSearch } from './搜索.js?v=avif-assets-1';
import { initImageViewer } from './图片查看器.js?v=avif-preview-2';
import { initTooltips } from './提示框.js';
import { initToolModal } from '../工具/弹窗.js?v=4b362bf-111';
import { initToolMenu } from '../工具/工具菜单.js?v=live-snapshot-10';
import { initServerStatus } from '../状态/服务器状态.js?v=live-snapshot-10';
import { initFunding } from '../状态/众筹数据.js?v=live-snapshot-10';
import { initFestivalCountdown } from '../状态/节日倒计时.js?v=live-snapshot-10';
import { initStars } from '../效果/星空.js';
import { initMeteors } from '../效果/流星.js';

function startPage() {
    initPortalHome();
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
    initTooltips();

    const requestedTask = new URLSearchParams(location.search).get('task');
    if (requestedTask && taskContent[requestedTask]) {
        document.documentElement.classList.remove('portal-home-document');
        document.documentElement.classList.add('tutorial-page-document');
        document.body.classList.remove('portal-home-view');
        document.body.classList.add('tutorial-page-view');
        if (navigateToTask(requestedTask)) return;
        document.documentElement.classList.remove('tutorial-page-document');
        document.documentElement.classList.add('portal-home-document');
        document.body.classList.remove('tutorial-page-view');
        document.body.classList.add('portal-home-view');
    }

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
