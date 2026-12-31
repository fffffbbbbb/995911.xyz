import { treeData, taskContent } from '../数据/教程数据.js?v=avif-assets-2';
import { initTree, navigateToTask } from './导航树.js?v=tutorial-reader-4';
import { createSectionOverviewCards, generateArticles } from './教程卡片.js?v=product-images-7';
import { initPortalHome } from './首页门户.js?v=live-snapshot-21';
import { initScrollSpy } from './滚动联动.js';
import { initSearch } from './搜索.js?v=avif-assets-1';
import { initImageViewer } from './图片查看器.js?v=avif-preview-2';
import { initTooltips } from './提示框.js';
import { initToolModal } from '../工具/弹窗.js?v=4b362bf-111';
import { initToolMenu } from '../工具/工具菜单.js?v=starmap-v2-site-20';
import { initServerStatus } from '../状态/服务器状态.js?v=live-snapshot-10';
import { initFunding } from '../状态/众筹数据.js?v=live-snapshot-10';
import { initFestivalCountdown } from '../状态/节日倒计时.js?v=live-snapshot-12';
import { initStars } from '../效果/星空.js';
import { initMeteors } from '../效果/流星.js';
import { findGuideForTask, getGuideEntryCount, getGuideGroup, getGuideTaskIds, guidePageUrl, guideTreeForGroup } from './教程分类.js?v=guide-categories-7';

function renderGuidePageHeader(group) {
    const header = document.getElementById('guide-page-header');
    if (!header) return;
    header.hidden = false;

    const back = document.createElement('a');
    back.className = 'guide-reader-back';
    back.href = '/';
    back.textContent = '← 所有指南';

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
    countValue.textContent = String(getGuideEntryCount(group));
    const countLabel = document.createElement('span');
    countLabel.textContent = '个主题';
    count.append(countValue, countLabel);
    const catalog = document.createElement('button');
    catalog.type = 'button';
    catalog.className = 'guide-reader-catalog';
    catalog.textContent = '目录';
    catalog.setAttribute('aria-label', '打开教程目录');
    header.replaceChildren(back, heading, count, catalog);
    document.title = `${group.title} · 星际公民 讨口子神教（教堂）`;
    return { header, catalog };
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
    const directory = document.createElement('div');
    directory.className = 'guide-directory-sections';
    group.sections.forEach((guideSection, index) => {
        const sectionBlock = document.createElement('section');
        sectionBlock.className = 'guide-directory-section';
        const sectionHeading = document.createElement('div');
        sectionHeading.className = 'guide-directory-section-heading';
        const label = document.createElement('span');
        label.className = 'guide-directory-index';
        label.textContent = String(index + 1).padStart(2, '0');
        const titleWrap = document.createElement('div');
        const sectionTitle = document.createElement('h3');
        sectionTitle.textContent = guideSection.title;
        const sectionCount = document.createElement('span');
        const availableItems = guideSection.items.filter((item) => taskContent[item.taskId]);
        sectionCount.textContent = `${availableItems.length} 个主题`;
        titleWrap.append(sectionTitle, sectionCount);
        sectionHeading.append(label, titleWrap);
        sectionBlock.append(sectionHeading, createSectionOverviewCards({ items: availableItems }));
        directory.appendChild(sectionBlock);
    });
    body.appendChild(directory);
    section.append(heading, body);
    mainContent.appendChild(section);
    return section;
}

function startGuideCategoryPage(group, initialTask = '', initialAnchor = '') {
    document.documentElement.classList.remove('portal-home-document', 'tutorial-page-document');
    document.documentElement.classList.add('guide-category-document');
    document.body.classList.remove('portal-home-view', 'tutorial-page-view');
    document.body.classList.add('guide-category-view', 'guide-accordion-view');

    const taskIds = getGuideTaskIds(group);
    const { catalog } = renderGuidePageHeader(group);
    const guideTree = guideTreeForGroup(group);
    const sidebar = document.getElementById('left-sidebar');
    document.querySelector('#left-sidebar .tree-title')?.remove();
    const sidebarHeading = document.createElement('div');
    sidebarHeading.className = 'guide-sidebar-heading';
    const sidebarTitle = document.createElement('span');
    sidebarTitle.textContent = '本指南目录';
    const sidebarOverview = document.createElement('button');
    sidebarOverview.type = 'button';
    sidebarOverview.className = 'guide-sidebar-overview';
    sidebarOverview.textContent = '分类概览';
    sidebarHeading.append(sidebarTitle, sidebarOverview);
    sidebar?.prepend(sidebarHeading);

    const backdrop = document.createElement('button');
    backdrop.type = 'button';
    backdrop.className = 'guide-directory-backdrop';
    backdrop.setAttribute('aria-label', '关闭教程目录');
    backdrop.hidden = true;
    document.body.appendChild(backdrop);

    const setDirectoryOpen = (isOpen) => {
        document.body.classList.toggle('guide-directory-open', isOpen);
        backdrop.hidden = !isOpen;
        catalog.setAttribute('aria-expanded', String(isOpen));
    };
    const closeDirectory = () => setDirectoryOpen(false);
    catalog.addEventListener('click', () => {
        if (window.matchMedia('(max-width: 760px)').matches) {
            const isOpen = !document.body.classList.contains('guide-directory-open');
            setDirectoryOpen(isOpen);
            if (isOpen) sidebar?.focus({ preventScroll: true });
            return;
        }
        showLanding();
    });
    backdrop.addEventListener('click', closeDirectory);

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

    let restoringHistory = false;
    let currentRoute = { taskId: '', anchorId: '' };

    const showLanding = (historyMode = 'push') => {
        document.querySelectorAll('#main-content .article-card').forEach((article) => {
            article.style.display = article.classList.contains('guide-landing-card') ? '' : 'none';
        });
        document.querySelectorAll('#tree-container .tree-node-content').forEach((node) => {
            node.classList.remove('active', 'active-ancestor');
        });
        currentRoute = { taskId: '', anchorId: '' };
        closeDirectory();
        const url = guidePageUrl(group.id);
        if (historyMode === 'replace') history.replaceState({ guide: group.id }, '', url);
        else if (historyMode === 'push' && location.search !== url.split('?')[1].replace(/^/, '?')) {
            history.pushState({ guide: group.id }, '', url);
        }
        document.getElementById('main-content')?.scrollTo({ top: 0, behavior: 'smooth' });
    };

    sidebarOverview.addEventListener('click', () => showLanding());
    window.addEventListener('tutorial-task-selected', (event) => {
        const { taskId, anchorId = '' } = event.detail || {};
        if (!taskIds.includes(taskId)) return;
        currentRoute = { taskId, anchorId };
        closeDirectory();
        const url = guidePageUrl(group.id, taskId, anchorId);
        if (!restoringHistory && location.pathname + location.search !== url) {
            history.pushState({ guide: group.id, task: taskId, anchor: anchorId }, '', url);
        }
    });
    window.addEventListener('popstate', () => {
        const params = new URLSearchParams(location.search);
        if (params.get('guide') !== group.id) return;
        const taskId = params.get('task') || '';
        const anchorId = params.get('anchor') || '';
        restoringHistory = true;
        if (taskId && taskIds.includes(taskId) && navigateToTask(taskId, anchorId)) {
            currentRoute = { taskId, anchorId };
        } else {
            showLanding('replace');
        }
        restoringHistory = false;
    });
    document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && document.body.classList.contains('guide-directory-open')) closeDirectory();
    });

    // Keep old deep links working while canonicalizing moved topics to their new category.
    const safeInitialTask = initialTask && taskIds.includes(initialTask) ? initialTask : '';
    restoringHistory = true;
    const initialTaskOpened = safeInitialTask && navigateToTask(safeInitialTask, initialAnchor);
    restoringHistory = false;
    if (initialTaskOpened) {
        currentRoute = { taskId: safeInitialTask, anchorId: initialAnchor };
        history.replaceState({ guide: group.id, task: safeInitialTask, anchor: initialAnchor }, '', guidePageUrl(group.id, safeInitialTask, initialAnchor));
    } else {
        showLanding('replace');
    }
}

function startPage() {
    const params = new URLSearchParams(location.search);
    const requestedGuide = params.get('guide');
    const requestedTask = params.get('task');
    const requestedAnchor = params.get('anchor') || '';
    const taskGroup = requestedTask ? findGuideForTask(requestedTask) : null;
    const requestedGroup = requestedGuide ? getGuideGroup(requestedGuide) : null;
    const guideGroup = taskGroup || requestedGroup;
    if (guideGroup) {
        startGuideCategoryPage(guideGroup, requestedTask, requestedAnchor);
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
