import { taskCarouselImages } from '../数据/图片数据.js?v=avif-preview-2';

export function initImageViewer() {
// =====================================================================
    // FULLSCREEN VIEWER
    // =====================================================================
    const fullscreenViewer = document.getElementById('fullscreen-viewer');
    const fullscreenImage = document.getElementById('fullscreen-image');
    const fullscreenImageContainer = document.getElementById('fullscreen-image-container');
    const fullscreenPrevBtn = document.getElementById('fullscreen-prev-btn');
    const fullscreenNextBtn = document.getElementById('fullscreen-next-btn');
    const fullscreenCloseBtn = document.getElementById('fullscreen-close-btn');
    const fullscreenCounter = document.getElementById('fullscreen-counter');
    let currentFullscreenTaskId = null;
    let currentFullscreenSlideIndex = 0;
    let currentFullscreenImages = [];
    let imageScale = 1;
    let imageTranslateX = 0;
    let imageTranslateY = 0;
    let isImageDragging = false;
    let imgDragStartX = 0, imgDragStartY = 0, imgDragStartTranslateX = 0, imgDragStartTranslateY = 0;

    function applyImageTransform() {
        fullscreenImage.style.transform = 'translate(' + imageTranslateX + 'px,' + imageTranslateY + 'px) scale(' + imageScale + ')';
    }

    function resetImageTransform() { imageScale = 1; imageTranslateX = 0; imageTranslateY = 0; applyImageTransform(); }

    function openFullscreenViewer(taskId, slideIndex) {
        const images = taskCarouselImages[taskId] || [];
        if (images.length === 0) return;
        currentFullscreenTaskId = taskId;
        currentFullscreenImages = images;
        currentFullscreenSlideIndex = slideIndex;
        resetImageTransform();
        showFullscreenImage();
        fullscreenViewer.classList.add('show');
        document.body.style.overflow = 'hidden';
    }

    function showFullscreenImage() {
        if (currentFullscreenImages.length === 0) return;
        fullscreenImage.src = currentFullscreenImages[currentFullscreenSlideIndex];
        fullscreenCounter.textContent = (currentFullscreenSlideIndex + 1) + ' / ' + currentFullscreenImages.length;
        resetImageTransform();
    }

    function nextFullscreenImage() {
        if (currentFullscreenImages.length <= 1) return;
        currentFullscreenSlideIndex = (currentFullscreenSlideIndex + 1) % currentFullscreenImages.length;
        showFullscreenImage();
    }

    function prevFullscreenImage() {
        if (currentFullscreenImages.length <= 1) return;
        currentFullscreenSlideIndex = (currentFullscreenSlideIndex - 1 + currentFullscreenImages.length) % currentFullscreenImages.length;
        showFullscreenImage();
    }

    function closeFullscreenViewer() {
        fullscreenViewer.classList.remove('show');
        document.body.style.overflow = '';
        currentFullscreenTaskId = null;
        currentFullscreenImages = [];
        currentFullscreenSlideIndex = 0;
        resetImageTransform();
    }

    fullscreenImageContainer.addEventListener('wheel', (e) => {
        e.preventDefault(); e.stopPropagation();
        const delta = e.deltaY > 0 ? -0.15 : 0.15;
        const newScale = Math.max(0.5, Math.min(10, imageScale + delta));
        const rect = fullscreenImageContainer.getBoundingClientRect();
        const mx = e.clientX - rect.left, my = e.clientY - rect.top;
        const ratio = newScale / imageScale;
        imageTranslateX = mx - ratio * (mx - imageTranslateX);
        imageTranslateY = my - ratio * (my - imageTranslateY);
        imageScale = newScale;
        applyImageTransform();
    }, { passive: false });

    fullscreenImageContainer.addEventListener('mousedown', (e) => {
        if (imageScale <= 1) return;
        if (e.target.closest('button')) return;
        isImageDragging = true;
        imgDragStartX = e.clientX; imgDragStartY = e.clientY;
        imgDragStartTranslateX = imageTranslateX; imgDragStartTranslateY = imageTranslateY;
        fullscreenImageContainer.classList.add('grabbing');
        e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
        if (!isImageDragging) return;
        imageTranslateX = imgDragStartTranslateX + (e.clientX - imgDragStartX);
        imageTranslateY = imgDragStartTranslateY + (e.clientY - imgDragStartY);
        applyImageTransform();
    });

    document.addEventListener('mouseup', () => {
        if (isImageDragging) { isImageDragging = false; fullscreenImageContainer.classList.remove('grabbing'); }
    });

    fullscreenImageContainer.addEventListener('dblclick', (e) => {
        if (e.target.closest('button')) return;
        e.preventDefault();
        resetImageTransform();
    });

    fullscreenPrevBtn.addEventListener('click', (e) => { e.stopPropagation(); prevFullscreenImage(); });
    fullscreenNextBtn.addEventListener('click', (e) => { e.stopPropagation(); nextFullscreenImage(); });
    fullscreenCloseBtn.addEventListener('click', (e) => { e.stopPropagation(); closeFullscreenViewer(); });
    fullscreenViewer.addEventListener('click', (e) => { if (e.target === fullscreenViewer) closeFullscreenViewer(); });

    document.addEventListener('keydown', (e) => {
        if (fullscreenViewer.classList.contains('show')) {
            if (e.key === 'Escape') closeFullscreenViewer();
            else if (e.key === 'ArrowLeft') prevFullscreenImage();
            else if (e.key === 'ArrowRight') nextFullscreenImage();
        }
    });

    return openFullscreenViewer;
}
