export function initTooltips() {
    const tooltip = document.getElementById('floating-tip');
    if (!tooltip) return;

    function showTooltip(target, text) {
        if (!text) return;
        tooltip.textContent = text;
        tooltip.style.display = 'block';
        const rect = target.getBoundingClientRect();
        const below = rect.bottom + 8;
        if (below + tooltip.offsetHeight > window.innerHeight) {
            tooltip.style.bottom = (window.innerHeight - rect.top + 8) + 'px';
            tooltip.style.top = 'auto';
        } else {
            tooltip.style.top = below + 'px';
            tooltip.style.bottom = 'auto';
        }
        tooltip.style.left = Math.max(8, Math.min(rect.left, window.innerWidth - tooltip.offsetWidth - 8)) + 'px';
    }

    document.addEventListener('mouseover', (event) => {
        const target = event.target.closest('[data-tooltip]');
        if (target) showTooltip(target, target.getAttribute('data-tooltip'));
    });
    document.addEventListener('mouseout', (event) => {
        if (event.target.closest('[data-tooltip]')) tooltip.style.display = 'none';
    });

    const festivalButton = document.getElementById('festival-btn');
    festivalButton?.addEventListener('mouseenter', () => showTooltip(festivalButton, festivalButton.getAttribute('data-tip')));
    festivalButton?.addEventListener('mouseleave', () => { tooltip.style.display = 'none'; });
}
