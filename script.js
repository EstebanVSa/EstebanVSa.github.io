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
  el.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') select(n); });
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

// Fondo reactivo

const fxCanvas = document.getElementById("bg-fx");

if (fxCanvas) {
    const ctx = fxCanvas.getContext("2d");
    const BANDS = 44;                 // bandas de frecuencia repartidas a lo ancho
    const GAP = 30;                   // separación entre puntos (px) -> más chico = más puntos
    const MAX_R = GAP * 0.15;         // radio máximo (casi se tocan abajo)
    const ROW_H = GAP * 0.95;         // alto de fila (filas intercaladas)
    const BASE_REACH = 0.1;          // altura mínima del degradado en reposo (fracción de H)
    const MAX_REACH = 0.50;           // altura máxima con música fuerte (fracción de H)
    const RED = "#ff0000";
    const RESPETAR_REDUCIR_MOVIMIENTO = false;
    const reduceMotion = RESPETAR_REDUCIR_MOVIMIENTO &&
        matchMedia("(prefers-reduced-motion: reduce)").matches;

    const levels = new Float32Array(BANDS);
    const peaks = new Float32Array(BANDS).fill(0.3);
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

        for (let i = 0; i < BANDS; i++) {
            let target;
            if (live) {
                const bin = Math.floor(Math.pow(i / BANDS, 1.3) * freqData.length * 0.7);
                const raw = freqData[bin] / 255;
                peaks[i] = Math.max(raw, peaks[i] * 0.995);          // el pico baja lento
                target = Math.min(1, raw / Math.max(peaks[i], 0.25)); // cada banda se normaliza con su propio pico
                } else {target = reduceMotion ? 0.16 : 0.16 + 0.1 * Math.sin(t / 700 + i * 0.45);   // ola suave en reposo
            }
            // sube rápido, baja lento
            levels[i] += (target - levels[i]) * (target > levels[i] ? 0.5 : 0.08);
        }

        ctx.clearRect(0, 0, W, H);
        // const shift = reduceMotion ? 0 : (mouse.x - 0.5) * -40;
        const rows = Math.ceil(H / ROW_H) + 1;

        for (let r = 0; r < rows; r++) {
            const dist = r * ROW_H;                  // distancia desde el borde inferior
            const y = H - dist - GAP * 0.3;
            const offset = (r % 2) * GAP / 2;        // filas intercaladas, como en el semitono

            for (let x = -GAP * 2 + offset/* + shift*/; x < W + GAP; x += GAP) {
                // nivel de audio en esta columna (interpolado entre bandas)
                const f = Math.max(0, Math.min(1, x / W)) * (BANDS - 1);
                const i0 = Math.floor(f), i1 = Math.min(BANDS - 1, i0 + 1);
                const lvl = levels[i0] + (levels[i1] - levels[i0]) * (f - i0);
                const near = Math.exp(-Math.pow((x / W - mouse.x) / 0.1, 2));

                // hasta qué altura llegan los puntos en esta columna
                const reach = H * (BASE_REACH + MAX_REACH * Math.min(1, lvl + near * 0.18));
                const k = 1 - dist / reach;          // 1 abajo -> 0 en la punta
                if (k <= 0.04) continue;

                const radius = MAX_R * Math.pow(k, 0.8);
                const g = Math.min(90, Math.round(25 + 55 * k * (0.4 + lvl) + 25 * near));

                // las puntas de las columnas fuertes se pintan de rojo
                ctx.fillStyle = (lvl > 0.72 && k < 0.35) ? RED : `rgb(${g},${g},${g})`;
                ctx.beginPath();
                ctx.arc(x, y, radius, 0, Math.PI * 2);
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