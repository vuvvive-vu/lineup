/* ============================================================
   CHRISTMAS THEME — декор (гирлянда, снег, снежинки, шапка)
   Ничего не ломает: вся разметка добавляется поверх, события
   не перехватываются (pointer-events: none).
   ============================================================ */
(() => {
  const params = new URLSearchParams(location.search);
  if (params.get('xmas') === 'off') return;
  // класс xmas ставится ранним inline-скриптом в <head>, чтобы не было вспышки
  // базовых (хэллоуинских) шрифтов до отрисовки; здесь только защита от двойного запуска
  if (window.__xmasDecorInit) return;
  window.__xmasDecorInit = true;
  const html = document.documentElement;
  html.classList.add('xmas');

  /* Демо-режим для показа лендинга без логина: ?preview=1 */
  if (params.get('preview') === '1') {
    const applyPreview = () => {
      document.getElementById('halloweenNoticeModal')?.classList.remove('show');
      const auth = document.getElementById('authScreen');
      const lobby = document.getElementById('lobby');
      if (auth) auth.style.display = 'none';
      if (lobby) lobby.classList.add('show');
      const nav = document.getElementById('navRight');
      if (nav && !nav.children.length) {
        nav.innerHTML = '<button class="avatar-btn" style="background:#d3253f;border:1px solid #fff;color:#fff;font-weight:700;">А</button><button class="btn-ghost">Выйти</button>';
      }
    };
    applyPreview();
    setTimeout(applyPreview, 400);
    setTimeout(applyPreview, 1200);
  }

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rand = (a, b) => a + Math.random() * (b - a);

  /* Рождественская версия: вместо хэллоуинского уведомления — обычное приветствие */
  const hwModal = document.getElementById('halloweenNoticeModal');
  if (hwModal) {
    hwModal.classList.remove('show');
    hwModal.style.display = 'none';
  }
  const welcomeM = document.getElementById('welcomeModal');
  if (welcomeM && !sessionStorage.getItem('togetherly_welcomed')) {
    welcomeM.classList.add('show');
  }
  const wIcon = welcomeM?.querySelector('.welcome-icon svg');
  if (wIcon) {
    wIcon.innerHTML = '<rect width="56" height="56" rx="16" fill="#451521" stroke="#8a2d3d" stroke-width="1"/>' +
      '<g stroke="#ffdfe4" stroke-width="1.7" stroke-linecap="round" fill="none" opacity=".95">' +
      '<path d="M28 14v28M14 28h28M18.1 18.1l19.8 19.8M37.9 18.1L18.1 37.9"/>' +
      '<path d="M28 18.4l-3-3M28 18.4l3-3M28 37.6l-3 3M28 37.6l3 3M18.4 28l-3-3M18.4 28l-3 3M37.6 28l3-3M37.6 28l3 3"/>' +
      '</g>';
  }

  /* ---------------- 1. Подложка: боке + сугробы ---------------- */
  const decor = document.createElement('div');
  decor.id = 'xmasDecor';
  decor.setAttribute('aria-hidden', 'true');
  // сугробы — только на лендинге/авторизации, в комнате они перекрывают чат
  const HILLS = `
      <svg class="hills-back" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="xhBack" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#ffe3ea"/>
            <stop offset=".55" stop-color="#f9d0da"/>
            <stop offset="1" stop-color="#f2bccb"/>
          </linearGradient>
        </defs>
        <path fill="url(#xhBack)" d="M0,68 C80,46 150,58 240,66 C330,74 390,34 490,34 C590,34 640,64 740,66 C840,68 900,30 1000,30 C1100,30 1160,60 1260,62 C1340,64 1390,48 1440,44 L1440,120 L0,120 Z"/>
      </svg>
      <svg class="hills-front" viewBox="0 0 1440 130" preserveAspectRatio="none" aria-hidden="true">
        <defs>
          <linearGradient id="xhFront" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stop-color="#ffffff"/>
            <stop offset=".45" stop-color="#fffafa"/>
            <stop offset="1" stop-color="#ffeaf0"/>
          </linearGradient>
        </defs>
        <path fill="url(#xhFront)" d="M0,70 C90,52 170,62 270,70 C370,78 430,40 540,38 C650,36 700,68 810,72 C920,76 970,42 1080,40 C1190,38 1250,66 1350,70 C1390,71 1420,66 1440,62 L1440,130 L0,130 Z"/>
      </svg>
      <div class="hills-sparkle"></div>`;
  decor.innerHTML = '';
  document.body.appendChild(decor);

  // сугробы лежат поверх страницы (fixed) на лендинге и всегда видны;
  // на экране входа они уходят за карточку, чтобы не закрывать форму
  const hills = document.createElement('div');
  if (document.getElementById('lobby')) {
    hills.className = 'xmas-hills';
    hills.setAttribute('aria-hidden', 'true');
    hills.innerHTML = HILLS;
    document.body.appendChild(hills);

    const lobbyRef = document.getElementById('lobby');
    const syncHillsLayer = () => html.classList.toggle('xmas-lobby', lobbyRef.classList.contains('show'));
    syncHillsLayer();
    new MutationObserver(syncHillsLayer).observe(lobbyRef, { attributes: true, attributeFilter: ['class'] });
  }

  /* ---------------- 2. Снежинки-декор ---------------- */
  const FLAKE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.1" stroke-linecap="round"><path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1"/><path d="M12 5.4 9.8 3.2M12 5.4l2.2-2.2M12 18.6l-2.2 2.2M12 18.6l2.2 2.2M5.4 12 3.2 9.8M5.4 12l-2.2 2.2M18.6 12l2.2-2.2M18.6 12l2.2 2.2"/></svg>';
  const flakes = [
    { top: '44%', left: '12%', size: 16, o: 0.12 },
    { top: '58%', left: '78%', size: 34, o: 0.1 },
    { top: '70%', left: '24%', size: 20, o: 0.12 },
    { top: '34%', left: '52%', size: 14, o: 0.09 }
  ];
  for (const f of flakes) {
    if (innerWidth < 560 && f.size > 24) continue;
    const el = document.createElement('span');
    el.className = 'xmas-flake';
    el.style.cssText = `top:${f.top};left:${f.left};width:${f.size}px;height:${f.size}px;opacity:${f.o};animation-delay:${rand(-40, 0)}s;animation-duration:${rand(38, 70)}s;`;
    el.innerHTML = FLAKE;
    decor.appendChild(el);
  }

  /* ---------------- 3. Гирлянда ---------------- */
  const SVGNS = 'http://www.w3.org/2000/svg';
  const COLORS = ['#ff4d5e', '#ffd447', '#4be08a', '#5aa9ff', '#c07cff', '#ff9440'];
  const garland = document.createElement('div');
  garland.className = 'xmas-garland';
  garland.setAttribute('aria-hidden', 'true');
  const svg = document.createElementNS(SVGNS, 'svg');
  svg.setAttribute('preserveAspectRatio', 'none');
  const wire = document.createElementNS(SVGNS, 'path');
  wire.setAttribute('class', 'wire');
  svg.appendChild(wire);
  garland.appendChild(svg);
  document.body.appendChild(garland);

  function buildGarland() {
    const w = Math.max(320, innerWidth);
    const h = garland.clientHeight || 108;
    const sag = w < 640 ? 11 : 30;
    const spans = Math.max(2, Math.round(w / (w < 640 ? 220 : 300)));
    const spanW = w / spans;
    const y0 = w < 640 ? 3 : 7;

    const yAt = (x) => {
      const frac = (x % spanW) / spanW;
      return y0 + sag * Math.sin(Math.PI * frac);
    };

    let d = '';
    for (let x = 0; x <= w; x += 4) {
      d += (x === 0 ? 'M' : 'L') + x + ' ' + yAt(x).toFixed(1);
    }
    wire.setAttribute('d', d);

    // лампочки
    garland.querySelectorAll('.xmas-bulb').forEach(b => b.remove());
    const total = spans * 5;
    for (let i = 0; i < total; i++) {
      const x = (i + 0.5) * (w / total);
      const y = yAt(x);
      const b = document.createElement('span');
      b.className = 'xmas-bulb';
      b.style.cssText = `left:${x}px;top:${y}px;--c:${COLORS[i % COLORS.length]};--f:${(0.55 + (i % 5) * 0.22).toFixed(2)};--d2:${rand(5, 9).toFixed(2)}s;--delay2:${rand(-9, 0).toFixed(2)}s;--bc:${rand(3.4, 5.8).toFixed(2)}s;--bd:${(-Math.random() * 5.8).toFixed(2)}s;`;
      const glass = document.createElement('i');
      glass.className = 'glass';
      b.appendChild(glass);
      garland.appendChild(b);
    }
  }

  /* ---------------- 4. Падающий снег ---------------- */
  const canvas = document.createElement('canvas');
  canvas.id = 'xmasSnowCanvas';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.appendChild(canvas);
  const ctx = canvas.getContext('2d');
  let W = 0, H = 0, dpr = 1, snow = [];

  function initSnow() {
    const count = Math.round(Math.min(120, (W * H) / 15000));
    snow = Array.from({ length: count }, () => ({
      x: Math.random() * W,
      y: Math.random() * H,
      r: rand(0.7, 2.4),
      vy: rand(12, 46),
      vx: rand(-10, 10),
      a: rand(0.18, 0.7),
      ph: rand(0, Math.PI * 2)
    }));
  }

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    W = innerWidth;
    H = innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    initSnow();
    buildGarland();
  }

  let last = performance.now();
  function frame(t) {
    const dt = Math.min(50, t - last) / 1000;
    last = t;
    ctx.clearRect(0, 0, W, H);
    for (const f of snow) {
      if (!reduceMotion) {
        f.y += f.vy * dt;
        f.x += f.vx * dt + Math.sin(t / 1500 + f.ph) * 0.3;
        if (f.y > H + 6) { f.y = -6; f.x = Math.random() * W; }
        if (f.x < -8) f.x = W + 8;
        if (f.x > W + 8) f.x = -8;
      }
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(255,255,255,${f.a})`;
      ctx.fill();
    }
    if (!reduceMotion) requestAnimationFrame(frame);
  }

  /* ---------------- 5. Шапка Санты на логотип ---------------- */
  const HAT = `
    <svg viewBox="0 0 52 44" fill="none" aria-hidden="true">
      <ellipse cx="26" cy="38.2" rx="15" ry="3.2" fill="#2a0208" opacity=".22"/>
      <path d="M12.5 28.6c.4-8.4 4.6-16.4 11.2-20.6 2-1.3 3.8-2 5.4-1.9 1.6.1 2.9.9 3.9 2.4 2.4 3.6 3.8 9.6 4.5 15.1.4 3 .6 5 .7 5Z" fill="#d8213c"/>
      <path d="M14.4 27c1-7 4.6-13.4 10.2-17 1.2-.8 2.2-1.2 3.1-1.2-2 3-4.6 5-6.2 8.6-1.2 2.7-1.8 6.2-2 9.6Z" fill="#ff6078" opacity=".42"/>
      <circle cx="28.5" cy="6.3" r="4.4" fill="#fff3f4"/>
      <rect x="7.5" y="27.4" width="36" height="8.4" rx="4.2" fill="#fff6f7"/>
      <rect x="7.5" y="27.4" width="36" height="8.4" rx="4.2" fill="url(#hatShade)"/>
      <defs>
        <linearGradient id="hatShade" x1="0" y1="27.4" x2="0" y2="35.8" gradientUnits="userSpaceOnUse">
          <stop stop-color="#c9304a" stop-opacity=".5"/><stop offset="1" stop-color="#fff" stop-opacity="0"/>
        </linearGradient>
      </defs>
    </svg>`;

  const logo = document.querySelector('.logo');
  if (logo && !logo.querySelector('.xmas-hat')) {
    const hat = document.createElement('span');
    hat.className = 'xmas-hat';
    hat.setAttribute('aria-hidden', 'true');
    hat.innerHTML = HAT;
    logo.insertBefore(hat, logo.firstChild);
  }

  /* ---------------- запуск ---------------- */
  resize();
  addEventListener('resize', () => {
    clearTimeout(resize._t);
    resize._t = setTimeout(resize, 150);
  }, { passive: true });
  requestAnimationFrame(frame);

  /* ---------------- 6. Гирлянда «живёт» при скролле ---------------- */
  // прячем гирлянду при прокрутке вниз и возвращаем при прокрутке вверх — на всех страницах
  let lastGlY = scrollY;
  const syncGarland = () => {
    const y = scrollY;
    if (y <= 30) {
      garland.classList.remove('is-hidden');
    } else if (Math.abs(y - lastGlY) > 2) {
      garland.classList.toggle('is-hidden', y > lastGlY);
    }
    lastGlY = y;
  };
  syncGarland();
  addEventListener('scroll', syncGarland, { passive: true });

  if (!reduceMotion) {
    let sway = 0, vel = 0, lastY = scrollY, raf = 0;
    const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

    const step = () => {
      vel += -sway * 0.085;   // возврат к равновесию
      vel *= 0.925;           // затухание
      sway = clamp(sway + vel, -1.3, 1.3);
      garland.style.transform = `rotate(${sway.toFixed(3)}deg)`;
      garland.style.setProperty('--bsway', (sway * 1.7).toFixed(3) + 'deg');

      if (Math.abs(sway) > 0.004 || Math.abs(vel) > 0.004) {
        raf = requestAnimationFrame(step);
      } else {
        sway = 0; vel = 0;
        garland.style.transform = '';
        garland.style.setProperty('--bsway', '0deg');
        raf = 0;
      }
    };

    addEventListener('scroll', () => {
      const y = scrollY;
      const dy = y - lastY;
      lastY = y;
      if (!dy) return;
      vel += clamp(dy * 0.0019, -0.5, 0.5);
      if (!raf) raf = requestAnimationFrame(step);
    }, { passive: true });
  }

  /* ---------------- 7. Новогоднее письмо ---------------- */
  // показываем на главной при заходе на сайт (новый визит или перезагрузка),
  // но не при возврате со страниц вроде faq/privacy; в комнате — никогда
  const isMainPage = !!(document.getElementById('lobby') || document.getElementById('authScreen'));
  const NOTE_SEEN_KEY = 'togetherly_xmas_note';
  let noteSeen = false;
  try { noteSeen = !!sessionStorage.getItem(NOTE_SEEN_KEY); } catch {}
  let isReload = false;
  try { isReload = (performance.getEntriesByType('navigation')[0] || {}).type === 'reload'; } catch {}
  if (isMainPage && (!noteSeen || isReload) && !document.getElementById('xmasNote')) {
    try { sessionStorage.setItem(NOTE_SEEN_KEY, '1'); } catch {}
    const NOTE = `
      <div class="xmas-note">
        <span class="xmas-note-tape" aria-hidden="true"></span>
        <span class="xmas-note-stamp" aria-hidden="true">
          <svg class="xmas-note-tree" viewBox="0 0 40 46" fill="none">
            <path d="M20 1.5l1.7 3.5 3.8.5-2.8 2.6.7 3.7-3.4-1.8-3.4 1.8.7-3.7-2.8-2.6 3.8-.5z" fill="#f7bf4d" stroke="#d99a26" stroke-width=".6" stroke-linejoin="round"/>
            <path d="M20 8.6 28.2 19H11.8Z" fill="#2f8a5b"/>
            <path d="M20 14.8 31.4 27H8.6Z" fill="#25744b"/>
            <path d="M20 21.6 34.6 36.6H5.4Z" fill="#1c5f3c"/>
            <path d="M12.1 18.3c2.7 1.4 5.2 1.4 7.9 0 2.7-1.4 5.2-1.4 7.9 0" stroke="#f6d37c" stroke-width="1.15" stroke-linecap="round"/>
            <path d="M9.4 26.3c3.2 1.7 6.4 1.7 9.6 0 3.2-1.7 6.4-1.7 9.6 0" stroke="#f6d37c" stroke-width="1.15" stroke-linecap="round"/>
            <circle cx="13.6" cy="22.3" r="1.6" fill="#e0435f"/>
            <circle cx="26.2" cy="21.9" r="1.45" fill="#8ec9ea"/>
            <circle cx="20" cy="30.8" r="1.7" fill="#ffd76a"/>
            <circle cx="15.3" cy="33.2" r="1.35" fill="#8ec9ea"/>
            <circle cx="24.9" cy="33.6" r="1.35" fill="#e0435f"/>
            <rect x="18.5" y="36.2" width="3" height="4.4" rx="1.2" fill="#8a5a2b"/>
          </svg>
          <span class="xmas-note-year"><span>2026</span><span>2027</span></span>
        </span>
        <span class="xmas-note-star" style="top:15%;left:17%" aria-hidden="true">✦</span>
        <span class="xmas-note-star" style="bottom:24%;left:5%;animation-delay:1.2s" aria-hidden="true">✦</span>
        <span class="xmas-note-star" style="bottom:7%;right:7%;animation-delay:2.1s" aria-hidden="true">✧</span>
        <div class="xmas-note-ho">XO XO XO</div>
        <h2 class="xmas-note-title" id="xmasNoteTitle">Merry Christmas<br><span>boys and girls!</span></h2>
        <p class="xmas-note-text">В честь предстоящего рождества мы постарались и тематически обновили сайт! Исследуйте новые обновления вместе с друзьями.</p>
        <p class="xmas-note-sign">Хорошего просмотра вместе с <b>togetherly</b>! 🎄</p>
        <button type="button" class="xmas-note-btn">С наступающим!</button>
      </div>`;

    const noteBg = document.createElement('div');
    noteBg.className = 'xmas-note-bg';
    noteBg.id = 'xmasNote';
    noteBg.setAttribute('role', 'dialog');
    noteBg.setAttribute('aria-modal', 'true');
    noteBg.setAttribute('aria-labelledby', 'xmasNoteTitle');
    noteBg.innerHTML = NOTE;
    document.body.appendChild(noteBg);

    let noteOpen = false;
    let yearTimer = null;
    const yearStamp = noteBg.querySelector('.xmas-note-stamp');
    const startYearCycle = () => {
      if (yearTimer || reduceMotion || !yearStamp) return;
      // раз в 3.2 с плавно меняем 2026 <-> 2027
      yearTimer = setInterval(() => yearStamp.classList.toggle('year-next'), 3200);
    };
    const stopYearCycle = () => {
      if (yearTimer) { clearInterval(yearTimer); yearTimer = null; }
    };
    const closeNote = () => {
      if (!noteOpen) return;
      noteOpen = false;
      stopYearCycle();
      noteBg.classList.remove('show');
      document.body.style.overflow = '';
      setTimeout(() => { if (!noteOpen) noteBg.remove(); }, 450);
    };
    const showNote = () => {
      noteOpen = true;
      noteBg.classList.add('show');
      document.body.style.overflow = 'hidden';
      noteBg.querySelector('.xmas-note-btn')?.focus({ preventScroll: true });
      startYearCycle();
    };

    noteBg.querySelector('.xmas-note-btn').addEventListener('click', closeNote);
    noteBg.addEventListener('click', e => { if (e.target === noteBg) closeNote(); });
    addEventListener('keydown', e => { if (e.key === 'Escape' && noteOpen) closeNote(); });

    // ждём, пока страница отрисуется и закроются другие окна (приветствие и т.п.)
    let noteTries = 0;
    const tryShowNote = () => {
      if (noteOpen || !noteBg.isConnected) return;
      if (document.querySelector('.modal-bg.show') && noteTries < 20) {
        noteTries++;
        setTimeout(tryShowNote, 500);
        return;
      }
      showNote();
    };
    setTimeout(tryShowNote, 650);
  }
})();
