document.addEventListener('DOMContentLoaded', () => {
    // 1. Animación de campo de estrellas galáctico
    const canvas = document.getElementById('starfield');
    const ctx = canvas.getContext('2d');
    let stars = [];

    function resizeCanvas() {
        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;
    }

    function initStars() {
        stars = [];
        const count = Math.floor((canvas.width * canvas.height) / 6000);
        for (let i = 0; i < count; i++) {
            stars.push({
                x: Math.random() * canvas.width,
                y: Math.random() * canvas.height,
                radius: Math.random() * 1.6,
                speed: Math.random() * 0.35 + 0.05,
                alpha: Math.random()
            });
        }
    }

    function animateStars() {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        stars.forEach(star => {
            ctx.beginPath();
            ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
            ctx.fillStyle = `rgba(255, 255, 255, ${star.alpha})`;
            ctx.fill();

            star.y -= star.speed;
            if (star.y < 0) {
                star.y = canvas.height;
                star.x = Math.random() * canvas.width;
            }
        });
        requestAnimationFrame(animateStars);
    }

    window.addEventListener('resize', () => {
        resizeCanvas();
        initStars();
    });

    resizeCanvas();
    initStars();
    animateStars();

    // 2. Copiar comandos de la terminal
    const copyBtn = document.getElementById('copyBtn');
    const installCode = document.getElementById('install-code');

    if (copyBtn && installCode) {
        copyBtn.addEventListener('click', () => {
            navigator.clipboard.writeText(installCode.innerText).then(() => {
                copyBtn.textContent = '¡Copiado!';
                setTimeout(() => {
                    copyBtn.textContent = 'Copiar Comandos';
                }, 2000);
            });
        });
    }

    // 3. Simulación de descarga de ISO
    const downloadBtn = document.getElementById('downloadBtn');
    const closeModalBtn = document.getElementById('closeModalBtn');
    const modal = document.getElementById('downloadModal');
    const fill = document.getElementById('progressFill');
    const status = document.getElementById('downloadStatus');
    let downloadInterval;

    if (downloadBtn) {
        downloadBtn.addEventListener('click', () => {
            modal.style.display = 'flex';
            let progress = 0;
            fill.style.width = '0%';

            clearInterval(downloadInterval);
            downloadInterval = setInterval(() => {
                progress += Math.floor(Math.random() * 15) + 5;
                if (progress >= 100) {
                    progress = 100;
                    fill.style.width = '100%';
                    status.textContent = '¡Listo! Archivo OSBIT-OS-v2.4.iso verificado y listo para grabar.';
                    clearInterval(downloadInterval);
                } else {
                    fill.style.width = progress + '%';
                    status.textContent = `Descargando paquetes del núcleo... ${progress}%`;
                }
            }, 300);
        });
    }

    if (closeModalBtn) {
        closeModalBtn.addEventListener('click', () => {
            modal.style.display = 'none';
            clearInterval(downloadInterval);
        });
    }
});
