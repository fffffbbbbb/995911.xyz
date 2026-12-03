import { treeData } from '../数据/教程数据.js';

// BUILD TREE
    // =====================================================================
    function buildTree(container, nodes, parentPath, onNodeSelect) {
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
                buildTree(childContainer, node.children, (parentPath ? parentPath + ' > ' : '') + node.name, onNodeSelect);
                wrapper.appendChild(childContainer);
            }

            container.appendChild(wrapper);
        });
    }

    // =====================================================================

export function initTree(onNodeSelect) {
    const container = document.getElementById('tree-container');
    if (container) buildTree(container, treeData, '', onNodeSelect);
}
