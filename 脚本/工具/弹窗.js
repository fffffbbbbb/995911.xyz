let overlay;
let titleElement;
let bodyElement;

export function initToolModal() {
    overlay = document.getElementById('modal-overlay');
    titleElement = document.getElementById('modal-title');
    bodyElement = document.getElementById('modal-body');
    document.getElementById('modal-close-btn')?.addEventListener('click', closeToolModal);
    overlay?.addEventListener('click', (event) => {
        if (event.target === overlay) closeToolModal();
    });
}

export function openToolModal(title, content = '') {
    if (!overlay || !bodyElement) return null;
    document.dispatchEvent(new Event('toolmodal:content-replaced'));
    bodyElement.removeAttribute('data-snapshot-tool');
    if (titleElement) titleElement.textContent = title;
    bodyElement.innerHTML = content;
    overlay.classList.add('show');
    return bodyElement;
}

export function closeToolModal() {
    overlay?.classList.remove('show');
    document.dispatchEvent(new Event('toolmodal:closed'));
}
