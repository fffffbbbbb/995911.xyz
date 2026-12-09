// 流星动画和随机播放间隔
function createShootingStar() {
        const el = document.createElement('div');
        el.className = 'shooting-star';
        const startX = Math.random() * 70 + 10;
        const startY = Math.random() * 40 + 5;
        const angle = -35 + Math.random() * 20;
        const distance = 120 + Math.random() * 80;
        const duration = 0.8 + Math.random() * 0.6;
        el.style.left = startX + 'vw';
        el.style.top = startY + 'vh';
        el.style.transform = `rotate(${angle}deg)`;
        document.body.appendChild(el);

        el.animate([
            { opacity: 0, transform: `rotate(${angle}deg) translateX(0)` },
            { opacity: 1, transform: `rotate(${angle}deg) translateX(0)`, offset: 0.05 },
            { opacity: 0, transform: `rotate(${angle}deg) translateX(${distance}px)` }
        ], { duration: duration * 1000, easing: 'ease-out' }).onfinish = () => el.remove();
    }

    // Schedule shooting stars
    function scheduleShootingStars() {
        const delay = 8000 + Math.random() * 20000;
        setTimeout(() => {
            createShootingStar();
            // Sometimes spawn two in quick succession
            if (Math.random() < 0.3) {
                setTimeout(createShootingStar, 200 + Math.random() * 600);
            }
            scheduleShootingStars();
        }, delay);
    }

export function initMeteors() {
    scheduleShootingStars();
}
