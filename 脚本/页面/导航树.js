import { treeData } from '../数据/教程数据.js?v=avif-assets-1';

function updateTreeConnectors(container) {
    const layer = container.querySelector('.tree-connector-layer');
    if (!layer) return;

    layer.replaceChildren();
    const active = container.querySelector('.tree-node-content.active');
    const height = Math.max(container.scrollHeight, container.clientHeight, 1);
    const width = Math.max(container.clientWidth, 1);
    layer.setAttribute('viewBox', `0 0 ${width} ${height}`);
    layer.setAttribute('width', width);
    layer.setAttribute('height', height);

    if (!active) return;
    const contents = Array.from(container.querySelectorAll('.tree-node-content'));
    const pathParts = active.dataset.path.split(' > ');
    const pathNodes = pathParts.map((_, index) => {
        const partialPath = pathParts.slice(0, index + 1).join(' > ');
        return contents.find((node) => node.dataset.path === partialPath);
    });
    if (pathNodes.some((node) => !node)) return;

    const containerTop = container.getBoundingClientRect().top;
    const points = pathNodes.map((node, index) => ({
        x: 10 + index * 10,
        y: node.getBoundingClientRect().top - containerTop + node.offsetHeight / 2
    }));
    let pathData = `M ${points[0].x} ${points[0].y}`;
    for (let index = 1; index < points.length; index += 1) {
        pathData += ` V ${points[index].y} H ${points[index].x}`;
    }

    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.classList.add('tree-connector-path');
    path.setAttribute('d', pathData);
    layer.appendChild(path);
}

// BUILD TREE
    // =====================================================================
    function buildTree(container, nodes, parentPath, onNodeSelect, rootContainer = container) {
        nodes.forEach(node => {
            const wrapper = document.createElement('div');
            wrapper.className = 'tree-node';

            const content = document.createElement('div');
            const hasChildren = node.children && node.children.length > 0;
            wrapper.classList.toggle('has-children', Boolean(hasChildren));
            content.className = 'tree-node-content' + (hasChildren ? ' is-parent' : ' is-leaf');
            content.dataset.taskId = node.id;
            content.dataset.nodeType = node.type || 'task';
            if (node.anchorId) content.dataset.anchorId = node.anchorId;
            content.dataset.path = (parentPath ? parentPath + ' > ' : '') + node.name;
            content.setAttribute('role', 'button');
            content.setAttribute('tabindex', '0');
            if (hasChildren) content.setAttribute('aria-expanded', 'false');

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
                    if (onNodeSelect) onNodeSelect();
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

                if (node.type !== 'category') {
                    // Show only the selected article. Multiple directory entries may point
                    // to different anchors within the same article.
                    document.querySelectorAll('.article-card').forEach(card => {
                        card.style.display = card.dataset.task === node.id ? '' : 'none';
                    });
                    window.dispatchEvent(new CustomEvent('tutorial-task-selected', {
                        detail: { taskId: node.id, anchorId: node.anchorId || '' }
                    }));
                    const section = node.anchorId
                        ? document.getElementById(node.anchorId)
                        : document.getElementById('section-' + node.id);
                    if (section) section.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }

                // Toggle expand/collapse
                if (hasChildren) {
                    const childContainer = wrapper.querySelector('.tree-children');
                    if (childContainer) {
                        childContainer.classList.toggle('open');
                        toggle.classList.toggle('expanded');
                        const isOpen = childContainer.classList.contains('open');
                        toggle.textContent = isOpen ? '▾' : '▶';
                        content.setAttribute('aria-expanded', String(isOpen));
                    }
                }
                updateTreeConnectors(rootContainer);
                window.setTimeout(() => updateTreeConnectors(rootContainer), 360);
            });

            if (hasChildren) {
                const childContainer = document.createElement('div');
                childContainer.className = 'tree-children';
                buildTree(childContainer, node.children, (parentPath ? parentPath + ' > ' : '') + node.name, onNodeSelect, rootContainer);
                wrapper.appendChild(childContainer);
            }

            container.appendChild(wrapper);

            content.addEventListener('keydown', (event) => {
                if (event.key !== 'Enter' && event.key !== ' ') return;
                event.preventDefault();
                content.click();
            });
        });
    }

    // =====================================================================

export function initTree(onNodeSelect, nodes = treeData) {
    const container = document.getElementById('tree-container');
    if (container) {
        container.querySelector('.tree-connector-layer')?.remove();
        const layer = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        layer.classList.add('tree-connector-layer');
        layer.setAttribute('aria-hidden', 'true');
        container.appendChild(layer);
        buildTree(container, nodes, '', onNodeSelect, container);
        updateTreeConnectors(container);
    }
}

export function navigateToTask(taskId, anchorId = '') {
    const container = document.getElementById('tree-container');
    if (!container) return false;

    const candidates = Array.from(container.querySelectorAll('.tree-node-content'))
        .filter((node) => node.dataset.taskId === taskId && node.dataset.nodeType !== 'category');
    const target = anchorId
        ? candidates.find((node) => node.dataset.anchorId === anchorId)
        : candidates.find((node) => !node.dataset.anchorId) || candidates[0];
    if (!target) return false;

    let nodeWrapper = target.closest('.tree-node');
    while (nodeWrapper) {
        const parentBranch = nodeWrapper.parentElement?.closest('.tree-children');
        if (!parentBranch) break;

        parentBranch.classList.add('open');
        const parentNode = parentBranch.parentElement?.closest('.tree-node');
        const parentContent = parentNode && Array.from(parentNode.children)
            .find((child) => child.classList.contains('tree-node-content'));
        const parentToggle = parentContent?.querySelector('.toggle');
        if (parentToggle) {
            parentToggle.classList.add('expanded');
            parentToggle.textContent = '▾';
            parentContent.setAttribute('aria-expanded', 'true');
        }
        nodeWrapper = parentNode;
    }

    target.click();

    const targetWrapper = target.closest('.tree-node');
    const targetBranch = targetWrapper && Array.from(targetWrapper.children)
        .find((child) => child.classList.contains('tree-children'));
    const targetToggle = target.querySelector('.toggle');
    if (targetBranch) {
        targetBranch.classList.add('open');
        targetToggle?.classList.add('expanded');
        if (targetToggle) targetToggle.textContent = '▾';
        target.setAttribute('aria-expanded', 'true');
    }

    updateTreeConnectors(container);
    window.setTimeout(() => {
        target.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        updateTreeConnectors(container);
    }, 360);
    return true;
}
