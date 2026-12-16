/* ============================================================
   AvatarCrop — квадратный кроппер аватара (как в Telegram).

   Использование:
     const dataUrl = await AvatarCrop.open(file); // null = отмена
     // dataUrl — квадрат 512×512 (jpeg/png, до ~345 КБ)

   Умеет: перетаскивание мышью/пальцем, щипок двумя пальцами,
   колесо мыши и ползунок масштаба, стрелки/±/пробел с клавиатуры,
   двойной клик — сброс. Результат всегда квадратный.
   ============================================================ */
(function () {
  'use strict';

  var OUT = 512;
  var MIN_Z = 1;
  var MAX_Z = 6;
  var MAX_CHARS = 460 * 1024; // ~345 КБ в base64 — с запасом под лимит сервера 512 КБ
  var MAX_PNG_CHARS = 140 * 1024; // PNG держим только для картинок с прозрачностью

  var els = null;
  var st = null;
  var isOpen = false;
  var resolveOpen = null;
  var rejectOpen = null;
  var lastFocus = null;
  var prevOverflow = '';
  var session = 0;

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function build() {
    var wrap = document.createElement('div');
    wrap.className = 'ac-overlay';
    wrap.setAttribute('role', 'dialog');
    wrap.setAttribute('aria-modal', 'true');
    wrap.setAttribute('aria-label', 'Фото профиля');
    wrap.innerHTML =
      '<div class="ac-card">' +
        '<div class="ac-head">' +
          '<div class="ac-title">Фото профиля</div>' +
          '<button type="button" class="ac-x" aria-label="Закрыть">✕</button>' +
        '</div>' +
        '<div class="ac-stage" tabindex="0" aria-label="Кадрирование: перетаскивай фото, чтобы выбрать часть">' +
          '<img class="ac-img" alt="" draggable="false">' +
          '<div class="ac-frame" aria-hidden="true"><span class="ac-circle"></span></div>' +
        '</div>' +
        '<div class="ac-zoom">' +
          '<button type="button" class="ac-zbtn" data-step="out" aria-label="Уменьшить">−</button>' +
          '<input class="ac-range" type="range" min="1" max="6" step="0.01" value="1" aria-label="Масштаб" disabled>' +
          '<button type="button" class="ac-zbtn" data-step="in" aria-label="Увеличить">+</button>' +
        '</div>' +
        '<div class="ac-actions">' +
          '<button type="button" class="ac-btn ac-cancel">Отмена</button>' +
          '<button type="button" class="ac-btn ac-apply" disabled>Готово</button>' +
        '</div>' +
      '</div>';
    document.body.appendChild(wrap);

    els = {
      overlay: wrap,
      card: wrap.querySelector('.ac-card'),
      stage: wrap.querySelector('.ac-stage'),
      img: wrap.querySelector('.ac-img'),
      range: wrap.querySelector('.ac-range'),
      apply: wrap.querySelector('.ac-apply'),
      close: wrap.querySelector('.ac-x'),
      cancel: wrap.querySelector('.ac-cancel'),
      zoomBtns: wrap.querySelectorAll('.ac-zbtn')
    };

    // --- кнопки ---
    els.close.addEventListener('click', cancel);
    els.cancel.addEventListener('click', cancel);
    els.apply.addEventListener('click', applyCrop);

    els.overlay.addEventListener('mousedown', function (e) {
      if (e.target === els.overlay) cancel();
    });

    Array.prototype.forEach.call(els.zoomBtns, function (btn) {
      btn.addEventListener('click', function () {
        if (!st) return;
        var f = btn.getAttribute('data-step') === 'in' ? 1.25 : 0.8;
        setZoom(st.z * f, 0, 0);
      });
    });

    els.range.addEventListener('input', function () {
      if (!st) return;
      setZoom(parseFloat(els.range.value), 0, 0);
    });

    // --- мышь / палец ---
    els.stage.addEventListener('pointerdown', onPointerDown);
    els.stage.addEventListener('pointermove', onPointerMove);
    els.stage.addEventListener('pointerup', onPointerUp);
    els.stage.addEventListener('pointercancel', onPointerUp);
    els.stage.addEventListener('lostpointercapture', onPointerUp);

    els.stage.addEventListener('wheel', onWheel, { passive: false });
    els.stage.addEventListener('dblclick', function () { resetView(); });
    els.stage.addEventListener('dragstart', function (e) { e.preventDefault(); });
    els.stage.addEventListener('keydown', onKeyDown);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', relayout);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', relayout);
  }

  function pt(e) {
    var r = els.stage.getBoundingClientRect();
    return {
      x: e.clientX - r.left - r.width / 2,
      y: e.clientY - r.top - r.height / 2
    };
  }

  function onPointerDown(e) {
    if (!st || els.apply.disabled) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    try { els.stage.setPointerCapture(e.pointerId); } catch (_) {}
    var p = pt(e);
    st.pointers.set(e.pointerId, p);

    if (st.pointers.size === 1) {
      st.pinch = null;
      st.drag = { x0: p.x, y0: p.y, tx0: st.tx, ty0: st.ty };
    } else if (st.pointers.size === 2) {
      startPinch();
    }
  }

  function startPinch() {
    var pts = Array.from(st.pointers.values());
    var a = pts[0], b = pts[1];
    st.drag = null;
    st.pinch = {
      d0: Math.max(1, Math.hypot(b.x - a.x, b.y - a.y)),
      z0: st.z,
      tx0: st.tx,
      ty0: st.ty,
      mx0: (a.x + b.x) / 2,
      my0: (a.y + b.y) / 2
    };
  }

  function onPointerMove(e) {
    if (!st) return;
    if (!st.pointers.has(e.pointerId)) return;
    var p = pt(e);
    st.pointers.set(e.pointerId, p);

    if (st.pointers.size >= 2 && st.pinch) {
      var pts = Array.from(st.pointers.values());
      var a = pts[0], b = pts[1];
      var d = Math.max(1, Math.hypot(b.x - a.x, b.y - a.y));
      var mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      var z = clamp(st.pinch.z0 * d / st.pinch.d0, MIN_Z, MAX_Z);
      var ratio = z / st.pinch.z0;
      st.z = z;
      st.tx = mx - (st.pinch.mx0 - st.pinch.tx0) * ratio;
      st.ty = my - (st.pinch.my0 - st.pinch.ty0) * ratio;
      syncZoomUI();
      applyTransform();
      return;
    }

    if (st.pointers.size === 1 && st.drag) {
      st.tx = st.drag.tx0 + (p.x - st.drag.x0);
      st.ty = st.drag.ty0 + (p.y - st.drag.y0);
      applyTransform();
    }
  }

  function onPointerUp(e) {
    if (!st) return;
    if (!st.pointers.has(e.pointerId)) return;
    st.pointers.delete(e.pointerId);
    try { els.stage.releasePointerCapture(e.pointerId); } catch (_) {}

    if (st.pointers.size === 1) {
      var left = st.pointers.values().next().value;
      st.pinch = null;
      st.drag = { x0: left.x, y0: left.y, tx0: st.tx, ty0: st.ty };
    } else if (st.pointers.size === 0) {
      st.pinch = null;
      st.drag = null;
    }
  }

  function onWheel(e) {
    if (!st) return;
    e.preventDefault();
    var d = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    var p = pt(e);
    setZoom(st.z * Math.exp(-d * 0.0015), p.x, p.y);
  }

  function onKeyDown(e) {
    if (!isOpen) return;
    if (e.key === 'Escape') { e.preventDefault(); cancel(); return; }
    if (document.activeElement !== els.stage) return;
    if (!st) return;
    var step = 14;
    if (e.key === 'ArrowLeft') { e.preventDefault(); st.tx -= step; applyTransform(); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); st.tx += step; applyTransform(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); st.ty -= step; applyTransform(); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); st.ty += step; applyTransform(); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom(st.z * 1.15, 0, 0); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); setZoom(st.z / 1.15, 0, 0); }
    else if (e.key === ' ') { e.preventDefault(); resetView(); }
  }

  /* px, py — точка, относительно которой меняется масштаб (от центра сцены) */
  function setZoom(next, px, py) {
    if (!st) return;
    var z1 = clamp(next, MIN_Z, MAX_Z);
    if (Math.abs(z1 - st.z) < 0.0005) return;
    var ratio = z1 / st.z;
    st.tx = px - (px - st.tx) * ratio;
    st.ty = py - (py - st.ty) * ratio;
    st.z = z1;
    syncZoomUI();
    applyTransform();
  }

  function syncZoomUI() {
    if (!els || !st) return;
    els.range.value = String(st.z);
  }

  function applyTransform() {
    if (!st) return;
    var maxX = Math.max(0, (st.bw * st.z - st.size) / 2);
    var maxY = Math.max(0, (st.bh * st.z - st.size) / 2);
    st.tx = clamp(st.tx, -maxX, maxX);
    st.ty = clamp(st.ty, -maxY, maxY);
    els.img.style.transform =
      'translate(-50%,-50%) translate(' + st.tx.toFixed(2) + 'px,' + st.ty.toFixed(2) + 'px) scale(' + st.z.toFixed(4) + ')';
  }

  function resetView() {
    if (!st) return;
    st.z = 1;
    st.tx = 0;
    st.ty = 0;
    syncZoomUI();
    applyTransform();
  }

  function relayout() {
    if (!isOpen || !st) return;
    var size = els.stage.getBoundingClientRect().width;
    if (!size || !isFinite(size)) return;
    var k = size / st.size;
    st.size = size;
    var base = size / Math.min(st.nw, st.nh);
    st.bw = st.nw * base;
    st.bh = st.nh * base;
    st.tx *= k;
    st.ty *= k;
    els.img.style.width = st.bw + 'px';
    els.img.style.height = st.bh + 'px';
    applyTransform();
  }

  function exportDataUrl() {
    var k = OUT / st.size;
    var canvas = document.createElement('canvas');
    canvas.width = OUT;
    canvas.height = OUT;
    var ctx = canvas.getContext('2d');
    ctx.imageSmoothingEnabled = true;
    if ('imageSmoothingQuality' in ctx) ctx.imageSmoothingQuality = 'high';

    var dw = st.bw * st.z * k;
    var dh = st.bh * st.z * k;
    var cx = OUT / 2 + st.tx * k;
    var cy = OUT / 2 + st.ty * k;
    ctx.drawImage(st.img, cx - dw / 2, cy - dh / 2, dw, dh);

    // сначала пробуем PNG (сохраняет прозрачность), если не влезает — JPEG
    var out = canvas.toDataURL('image/png');
    if (out.length > MAX_PNG_CHARS) {
      ctx.globalCompositeOperation = 'destination-over';
      ctx.fillStyle = '#1a1018';
      ctx.fillRect(0, 0, OUT, OUT);
      ctx.globalCompositeOperation = 'source-over';
      var q = 0.86;
      out = canvas.toDataURL('image/jpeg', q);
      while (out.length > MAX_CHARS && q > 0.5) {
        q -= 0.08;
        out = canvas.toDataURL('image/jpeg', q);
      }
    }
    return out;
  }

  function applyCrop() {
    if (!st || els.apply.disabled) return;
    var out;
    try { out = exportDataUrl(); } catch (e) { return; }
    finish(out);
  }

  function cancel() { finish(null); }

  function teardown() {
    isOpen = false;
    session++;
    if (st && st.url) { try { URL.revokeObjectURL(st.url); } catch (_) {} }
    st = null;
    els.img.onload = null;
    els.img.onerror = null;
    els.img.removeAttribute('src');
    els.img.style.width = '';
    els.img.style.height = '';
    els.img.style.transform = '';
    els.overlay.classList.remove('show', 'ac-ready');
    els.apply.disabled = true;
    els.range.disabled = true;
    els.range.value = '1';
    document.documentElement.style.overflow = prevOverflow;
    var r = resolveOpen;
    var rj = rejectOpen;
    resolveOpen = null;
    rejectOpen = null;
    if (lastFocus && typeof lastFocus.focus === 'function') {
      try { lastFocus.focus({ preventScroll: true }); } catch (_) { try { lastFocus.focus(); } catch (_) {} }
    }
    lastFocus = null;
    return { resolve: r, reject: rj };
  }

  function finish(result) {
    if (!isOpen) return;
    var t = teardown();
    if (t.resolve) t.resolve(result);
  }

  function failOpen(err) {
    if (!isOpen) return;
    var t = teardown();
    if (t.reject) t.reject(err);
    else if (t.resolve) t.resolve(null);
  }

  function open(file) {
    if (!file) return Promise.resolve(null);
    return new Promise(function (resolve, reject) {
      if (isOpen) { resolve(null); return; }
      if (!els) build();

      isOpen = true;
      session++;
      var mySession = session;
      resolveOpen = resolve;
      rejectOpen = reject;
      lastFocus = document.activeElement;
      prevOverflow = document.documentElement.style.overflow;
      document.documentElement.style.overflow = 'hidden';

      els.apply.disabled = true;
      els.range.disabled = true;
      els.range.value = '1';
      els.overlay.classList.remove('ac-ready');
      els.overlay.classList.add('show');

      var url = URL.createObjectURL(file);
      var im = els.img;

      im.onload = function () {
        if (!isOpen || mySession !== session) { try { URL.revokeObjectURL(url); } catch (_) {} return; }
        var size = Math.round(els.stage.getBoundingClientRect().width);
        var nw = im.naturalWidth || im.width;
        var nh = im.naturalHeight || im.height;
        if (!size || !nw || !nh) {
          failOpen(new Error('empty image'));
          return;
        }
        var base = size / Math.min(nw, nh);
        st = {
          img: im,
          url: url,
          size: size,
          nw: nw,
          nh: nh,
          bw: nw * base,
          bh: nh * base,
          z: 1,
          tx: 0,
          ty: 0,
          pointers: new Map(),
          pinch: null,
          drag: null
        };
        im.style.width = st.bw + 'px';
        im.style.height = st.bh + 'px';
        els.apply.disabled = false;
        els.range.disabled = false;
        els.overlay.classList.add('ac-ready');
        applyTransform();
        try { els.stage.focus({ preventScroll: true }); } catch (_) { try { els.stage.focus(); } catch (_) {} }
      };

      im.onerror = function () {
        try { URL.revokeObjectURL(url); } catch (_) {}
        if (mySession === session) failOpen(new Error('decode'));
      };

      im.src = url;
    });
  }

  window.AvatarCrop = { open: open };
})();
