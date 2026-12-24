let overlay;
let titleElement;
let bodyElement;
let pageScrollSnapshot = null;

const PAGE_STYLE_PROPERTIES = ['position', 'top', 'left', 'right', 'width', 'overflow', 'overflow-x', 'overflow-y'];

function captureInlineStyles(element, properties) {
    return new Map(properties.map((property) => [
        property,
        {
            value: element.style.getPropertyValue(property),
            priority: element.style.getPropertyPriority(property),
        },
    ]));
}

function restoreInlineStyles(element, snapshot) {
    snapshot.forEach(({ value, priority }, property) => {
        if (value) element.style.setProperty(property, value, priority);
        else element.style.removeProperty(property);
    });
}

function lockPageScroll() {
    if (pageScrollSnapshot || !document.body) return;

    const html = document.documentElement;
    const body = document.body;
    const computedHtml = getComputedStyle(html);
    const computedBody = getComputedStyle(body);
    const documentCanScroll = [computedHtml.overflowY, computedBody.overflowY]
        .some((value) => value === 'auto' || value === 'scroll');
    const scrollX = window.scrollX || html.scrollLeft || 0;
    const scrollY = window.scrollY || html.scrollTop || body.scrollTop || 0;

    pageScrollSnapshot = {
        scrollX,
        scrollY,
        documentCanScroll,
        bodyStyles: captureInlineStyles(body, PAGE_STYLE_PROPERTIES),
        innerScrollPositions: ['#main-content', '#left-sidebar']
            .map((selector) => document.querySelector(selector))
            .filter(Boolean)
            .map((element) => ({ element, top: element.scrollTop })),
    };

    html.classList.add('tool-modal-open');
    body.classList.add('tool-modal-open');

    if (documentCanScroll) {
        body.style.setProperty('position', 'fixed');
        body.style.setProperty('top', `${-scrollY}px`);
        body.style.setProperty('left', `${-scrollX}px`);
        body.style.setProperty('right', '0');
        body.style.setProperty('width', '100%');
        body.style.setProperty('overflow', 'hidden');
    }
}

function unlockPageScroll() {
    if (!pageScrollSnapshot) return;

    const snapshot = pageScrollSnapshot;
    pageScrollSnapshot = null;
    const html = document.documentElement;
    const body = document.body;

    html.classList.remove('tool-modal-open');
    body.classList.remove('tool-modal-open');
    restoreInlineStyles(body, snapshot.bodyStyles);

    snapshot.innerScrollPositions.forEach(({ element, top }) => {
        if (element.isConnected) element.scrollTop = top;
    });
    if (snapshot.documentCanScroll) window.scrollTo(snapshot.scrollX, snapshot.scrollY);
}

export function initToolModal() {
    overlay = document.getElementById('modal-overlay');
    titleElement = document.getElementById('modal-title');
    bodyElement = document.getElementById('modal-body');
    document.getElementById('modal-close-btn')?.addEventListener('click', closeToolModal);
    overlay?.addEventListener('click', (event) => {
        if (event.target === overlay) closeToolModal();
    });
    overlay?.addEventListener('touchmove', (event) => {
        if (event.target === overlay) event.preventDefault();
    }, { passive: false });
}

export function openToolModal(title, content = '') {
    if (!overlay || !bodyElement) return null;
    document.dispatchEvent(new Event('toolmodal:content-replaced'));
    bodyElement.removeAttribute('data-snapshot-tool');
    if (titleElement) titleElement.textContent = title;
    bodyElement.innerHTML = content;
    lockPageScroll();
    overlay.classList.add('show');
    return bodyElement;
}

export function closeToolModal() {
    overlay?.classList.remove('show');
    unlockPageScroll();
    document.dispatchEvent(new Event('toolmodal:closed'));
}
