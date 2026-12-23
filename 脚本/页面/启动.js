import { treeData, taskContent } from '../数据/教程数据.js?v=avif-assets-2';
import { initTree, navigateToTask } from './导航树.js?v=tutorial-reader-3';
import { createSectionOverviewCards, generateArticles } from './教程卡片.js?v=product-images-6';
import { initPortalHome } from './首页门户.js?v=live-snapshot-12';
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
import { findGuideForTask, getGuideGroup, getGuideTaskIds, guidePageUrl, guideTreeForGroup } from './教程分类.js?v=guide-categories-3';

function renderGuidePageHeader(group, taskCount) {
    const header = document.getElementById('guide-page-header');
    if (!header) return;
    header.hidden = false;

    const back = document.createElement('a');
    back.className = 'guide-reader-back';
    back.href = '/';
    back.textContent = '← 返回首页';

    const heading = document.createElement('div');
    heading.className = 'guide-reader-heading';
    const kicker = document.createElement('span');
    kicker.className = 'guide-reader-kicker';
    kicker.textContent = `${group.number} / ${group.kicker}`;
    const title = document.createElement('h1');
    title.textContent = group.title;
    const description = document.createElement('p');
    description.textContent = group.description;
    heading.append(kicker, title, description);

    const count = document.createElement('span');
    count.className = 'guide-reader-count';
    const countValue = document.createElement('b');
    countValue.textContent = String(taskCount);
    const countLabel = document.createElement('span');
    countLabel.textContent = '篇教程';
    count.append(countValue, countLabel);
    header.replaceChildren(back, heading, count);
    document.title = `${group.title} · 星际公民 讨口子神教（教堂）`;
}

function renderGuideLanding(group) {
    const mainContent = document.getElementById('main-content');
    if (!mainContent || !group.landing) return null;

    const section = document.createElement('section');
    section.id = 'section-guide-landing';
    section.className = 'article-card guide-landing-card';
    section.dataset.task = '__guide-landing';

    const heading = document.createElement('h2');
    heading.textContent = group.landing.title;
    const body = document.createElement('div');
    body.className = 'article-body';
    const intro = document.createElement('p');
    intro.textContent = group.landing.intro || group.description;
    body.appendChild(intro);
    body.appendChild(createSectionOverviewCards({ items: group.landing.items || [] }));
    section.append(heading, body);
    mainContent.appendChild(section);
    return section;
}

function startGuideCategoryPage(group) {
    document.documentElement.classList.remove('portal-home-document', 'tutorial-page-document');
    document.documentElement.classList.add('guide-category-document');
    document.body.classList.remove('portal-home-view', 'tutorial-page-view');
    document.body.classList.add('guide-category-view', 'guide-accordion-view');

    const taskIds = getGuideTaskIds(group);
    renderGuidePageHeader(group, taskIds.length);
    const guideTree = guideTreeForGroup(group);
    document.querySelector('#left-sidebar .tree-title')?.remove();
    initTree(() => {}, guideTree);
    const openImageViewer = initImageViewer();
    const allowedTaskIds = new Set(taskIds);
    const landing = renderGuideLanding(group);
    generateArticles(openImageViewer, { taskIds: allowedTaskIds, includeFooter: false });
    document.querySelectorAll('#main-content .article-card:not(.guide-landing-card)').forEach((article) => {
        article.style.display = 'none';
    });
    if (landing) landing.style.display = '';
    initScrollSpy();
    initTooltips();

    // 分类页每次打开或刷新都从导航概览开始，教程选择只影响当前页面。
    history.replaceState(history.state, '', guidePageUrl(group.id));
}

function startPage() {
    const params = new URLSearchParams(location.search);
    const requestedGuide = params.get('guide');
    const requestedTask = params.get('task');
    const guideGroup = requestedGuide
        ? getGuideGroup(requestedGuide)
        : requestedTask ? findGuideForTask(requestedTask) : null;
    if (guideGroup) {
        if (!requestedGuide && requestedTask) {
            history.replaceState(history.state, '', guidePageUrl(guideGroup.id, requestedTask));
        }
        startGuideCategoryPage(guideGroup);
        return;
    }
    if (requestedGuide) {
        document.documentElement.classList.remove('guide-category-document');
        document.documentElement.classList.add('portal-home-document');
        document.body.classList.remove('guide-category-view');
        document.body.classList.add('portal-home-view');
    }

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
