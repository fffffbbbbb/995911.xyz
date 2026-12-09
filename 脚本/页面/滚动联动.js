// ACTIVE SECTION TRACKING
    // =====================================================================
    export function initScrollSpy() {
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
