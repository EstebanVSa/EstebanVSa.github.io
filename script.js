const items  = [...document.querySelectorAll('.item')];
const panels = [...document.querySelectorAll('.panel')];
let current = 0;
let openPanel = null;

function select(i) {
  current = (i + items.length) % items.length;
  items.forEach((el, n) => el.classList.toggle('is-active', n === current));
  items[current].focus({ preventScroll: true });
}

// Los videos se cargan solo al abrir el panel y se detienen al cerrarlo
function open(id) {
  openPanel = document.getElementById(id);
  openPanel.querySelectorAll('iframe[data-src]').forEach(f => { f.src = f.dataset.src; });
  openPanel.classList.add('open');
  openPanel.setAttribute('aria-hidden', 'false');
  openPanel.querySelector('.back').focus();
}

function close() {
  if (!openPanel) return;
  openPanel.querySelectorAll('iframe').forEach(f => { f.removeAttribute('src'); });
  openPanel.classList.remove('open');
  openPanel.setAttribute('aria-hidden', 'true');
  openPanel = null;
  if (heroVisible()) { if (lastTrigger) lastTrigger.focus(); }
  else items[current].focus();
}

items.forEach((el, n) => {
  el.addEventListener('mouseenter', () => select(n));
  el.addEventListener('click', () => open(el.dataset.panel));
});
panels.forEach(p => p.querySelector('.back').addEventListener('click', close));

document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { if (openPanel) return close(); return showHero(); }
  if (openPanel) return;
  if (heroVisible()) {
    const enBoton = e.target.closest && e.target.closest('button, a');
    if (e.key === 'ArrowDown' || e.key === 'PageDown' || (!enBoton && (e.key === 'Enter' || e.key === ' '))) {
      e.preventDefault(); hideHero();
    }
    return;
  }
  if (e.key === 'ArrowDown') { e.preventDefault(); select(current + 1); }
  if (e.key === 'ArrowUp')   { e.preventDefault(); select(current - 1); }
});

select(0);

// ---------- Musica de fondo ----------

const bgAudio = document.getElementById("bg-audio");
let audioCtx = null;
let analyser = null;
let freqData = null;

// Conecta la música a un analizador para que el fondo pueda "oírla".
// Debe crearse dentro de un gesto del usuario (click/tecla).
function setupAnalyser() {
    if (analyser || !bgAudio) return;
    // Con file:// el navegador silencia el audio analizado: solo funciona en servidor
    if (location.protocol === "file:") {
        console.info("[fondo] Abierto como file://: el fondo no puede analizar la música.");
        return;
    }

    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;

    try {
        audioCtx = new AC();
        const source = audioCtx.createMediaElementSource(bgAudio);
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 256;
        analyser.smoothingTimeConstant = 0.75;
        source.connect(analyser);
        analyser.connect(audioCtx.destination);
        freqData = new Uint8Array(analyser.frequencyBinCount);
        console.log("[fondo] Analizador de audio conectado");
    } catch (error) {
        console.warn("Analizador de audio no disponible:", error);
    }
}

if (bgAudio) {
    bgAudio.volume = 0.7;

    let audioStarted = false;

    function startBackgroundMusic() {
        if (audioStarted) return;

        setupAnalyser();
        if (audioCtx && audioCtx.state === "suspended") audioCtx.resume();

        bgAudio.play()
            .then(() => {
                audioStarted = true;
                console.log("Música iniciada correctamente");
            })
            .catch(error => {
                console.error("Error reproduciendo música:", error);
            });
    }

    document.addEventListener("click", startBackgroundMusic);
    document.addEventListener("keydown", startBackgroundMusic);
} else {
    console.error("No se encontró el elemento bg-audio");
}

// ---------- Fondo reactivo: barras inclinadas ----------
// Responden a la música (si suena) y al mouse. Sin degradados: colores planos.

const fxCanvas = document.getElementById("bg-fx");

if (fxCanvas) {
    const ctx = fxCanvas.getContext("2d");
    const BARS = 44;
    const TILT = Math.tan(8 * Math.PI / 180);   // misma inclinación que el menú
    const RED = "#ff0000";
    const RESPETAR_REDUCIR_MOVIMIENTO = false;
    const reduceMotion = RESPETAR_REDUCIR_MOVIMIENTO &&
        matchMedia("(prefers-reduced-motion: reduce)").matches;

    const levels = new Float32Array(BARS);
    const mouse = { x: 0.5, tx: 0.5 };
    let W = 0, H = 0;

    function resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        W = fxCanvas.clientWidth;
        H = fxCanvas.clientHeight;
        fxCanvas.width = W * dpr;
        fxCanvas.height = H * dpr;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    window.addEventListener("resize", resize);
    resize();
    console.log(`[fondo] canvas ${W}x${H} · reducir movimiento: ${reduceMotion}`);
    if (!W || !H) console.warn("[fondo] El canvas mide 0: revisa que style.css tenga la regla .bg-fx");

    window.addEventListener("pointermove", e => {
        mouse.tx = e.clientX / window.innerWidth;
    });

    function frame(t) {
        mouse.x += (mouse.tx - mouse.x) * 0.08;

        let live = false;
        if (analyser && bgAudio && !bgAudio.paused) {
            analyser.getByteFrequencyData(freqData);
            live = freqData.some(v => v > 0);
        }

        for (let i = 0; i < BARS; i++) {
            let target;
            if (live) {
                const bin = Math.floor(Math.pow(i / BARS, 1.6) * freqData.length * 0.7);
                target = Math.min(1, (freqData[bin] / 255) * (1 + 0.8 * i / BARS));
            } else {
                target = reduceMotion ? 0.16 : 0.16 + 0.1 * Math.sin(t / 700 + i * 0.45);   // ola suave en reposo
            }
            // sube rápido, baja lento
            levels[i] += (target - levels[i]) * (target > levels[i] ? 0.5 : 0.08);
        }

        ctx.clearRect(0, 0, W, H);
        const bw = W / BARS;
        const maxH = H * 0.62;
        const shift = reduceMotion ? 0 : (mouse.x - 0.5) * -40;   // paralaje: el campo se mueve contra el mouse

        for (let i = -1; i <= BARS; i++) {
            const lvl = levels[Math.max(0, Math.min(BARS - 1, i))];
            const near = Math.exp(-Math.pow(((i + 0.5) * bw / W - mouse.x) / 0.1, 2));
            const h = maxH * Math.min(1, lvl + near * 0.18);
            const x = i * bw + shift;
            const w = bw * 0.62;
            const g = Math.round(40 + 70 * lvl + 60 * near);   // gris plano por barra

            ctx.fillStyle = `rgb(${g},${g},${g})`;
            ctx.beginPath();
            ctx.moveTo(x, H);
            ctx.lineTo(x + w, H);
            ctx.lineTo(x + w + h * TILT, H - h);
            ctx.lineTo(x + h * TILT, H - h);
            ctx.closePath();
            ctx.fill();

            if (lvl > 0.72) {
                const c = 6;
                ctx.fillStyle = RED;
                ctx.beginPath();
                ctx.moveTo(x + (h - c) * TILT, H - h + c);
                ctx.lineTo(x + w + (h - c) * TILT, H - h + c);
                ctx.lineTo(x + w + h * TILT, H - h);
                ctx.lineTo(x + h * TILT, H - h);
                ctx.closePath();
                ctx.fill();
            }
        }

        requestAnimationFrame(frame);
    }

    requestAnimationFrame(frame);
}

// ---------- Portada: transición portada <-> menú ----------

const hero = document.getElementById('hero');
const menuNav = document.querySelector('.menu');
const homeBtn = document.querySelector('.home-btn');
let heroLock = false;
let lastTrigger = null;

function heroVisible() { return !hero.classList.contains('is-away'); }

function lockHero() {
  heroLock = true;
  setTimeout(() => { heroLock = false; }, 1100);
}

function hideHero() {
  if (!heroVisible() || heroLock || openPanel) return;
  lockHero();
  hero.classList.add('is-away');
  hero.setAttribute('inert', '');
  hero.setAttribute('aria-hidden', 'true');
  menuNav.removeAttribute('inert');
  homeBtn.removeAttribute('inert');
  document.body.classList.add('in-menu');
  items[current].focus({ preventScroll: true });
}

function showHero() {
  if (heroVisible() || heroLock || openPanel) return;
  lockHero();
  hero.classList.remove('is-away');
  hero.removeAttribute('inert');
  hero.setAttribute('aria-hidden', 'false');
  menuNav.setAttribute('inert', '');
  homeBtn.setAttribute('inert', '');
  document.body.classList.remove('in-menu');
}

homeBtn.addEventListener('click', showHero);
hero.querySelectorAll('[data-hero-menu]').forEach(b => b.addEventListener('click', hideHero));
hero.querySelectorAll('[data-panel]').forEach(b => b.addEventListener('click', () => {
  lastTrigger = b;
  open(b.dataset.panel);
}));

// Scroll con rueda: baja = entrar al menú, sube = volver a la portada
window.addEventListener('wheel', e => {
  if (openPanel) return;
  if (heroVisible() && e.deltaY > 20) hideHero();
  else if (!heroVisible() && e.deltaY < -20) showHero();
}, { passive: true });

// Deslizar en pantallas táctiles
let touchY = null;
window.addEventListener('touchstart', e => { touchY = e.touches[0].clientY; }, { passive: true });
window.addEventListener('touchend', e => {
  if (touchY === null || openPanel) return;
  const dy = e.changedTouches[0].clientY - touchY;
  touchY = null;
  if (dy < -50) hideHero();
  else if (dy > 50) showHero();
}, { passive: true });
