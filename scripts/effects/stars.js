    // =====================================================================
    // STARS
    // =====================================================================
    function createStars() {
        const container = document.getElementById('stars-container');
        if (!container) return;
        container.innerHTML = '';
        const colorPool = ['#fff', '#fff', '#fff', '#fff', '#fff', '#fff', '#b3d9ff', '#ffe0b3', '#ffcccc'];
        
        // Layer 1: Distant small stars (200)
        for (let i = 0; i < 200; i++) {
            const star = document.createElement('div');
            star.className = 'star star-layer-1';
            const isColored = Math.random() < 0.08;
            if (isColored) { star.classList.add('colored'); star.style.color = colorPool[Math.floor(Math.random() * colorPool.length)]; star.style.backgroundColor = 'currentColor'; }
            star.style.left = (Math.random() * 100) + 'vw';
            star.style.top = (Math.random() * 100) + 'vh';
            const size = Math.random() * 1 + 0.5;
            star.style.width = size + 'px';
            star.style.height = size + 'px';
            star.style.animationDuration = (Math.random() * 4 + 4) + 's';
            star.style.animationDelay = (Math.random() * 8) + 's';
            container.appendChild(star);
        }
        // Layer 2: Medium stars (80)
        for (let i = 0; i < 80; i++) {
            const star = document.createElement('div');
            star.className = 'star star-layer-2';
            const isColored = Math.random() < 0.12;
            if (isColored) { star.classList.add('colored'); star.style.color = colorPool[Math.floor(Math.random() * colorPool.length)]; star.style.backgroundColor = 'currentColor'; }
            star.style.left = (Math.random() * 100) + 'vw';
            star.style.top = (Math.random() * 100) + 'vh';
            const size = Math.random() * 1.5 + 1;
            star.style.width = size + 'px';
            star.style.height = size + 'px';
            star.style.animationDuration = (Math.random() * 3 + 3) + 's';
            star.style.animationDelay = (Math.random() * 6) + 's';
            container.appendChild(star);
        }
        // Layer 3: Large bright stars (30)
        for (let i = 0; i < 30; i++) {
            const star = document.createElement('div');
            star.className = 'star star-layer-3';
            const isColored = Math.random() < 0.2;
            if (isColored) { star.classList.add('colored'); star.style.color = colorPool[Math.floor(Math.random() * colorPool.length)]; star.style.backgroundColor = 'currentColor'; }
            star.style.left = (Math.random() * 100) + 'vw';
            star.style.top = (Math.random() * 100) + 'vh';
            const size = Math.random() * 1.5 + 1.5;
            star.style.width = size + 'px';
            star.style.height = size + 'px';
            star.style.animationDuration = (Math.random() * 2 + 2) + 's';
            star.style.animationDelay = (Math.random() * 4) + 's';
            container.appendChild(star);
        }
    }

    // ===== Shooting stars =====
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

