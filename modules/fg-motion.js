/* Freight Greatz — shared motion layer: the Keystone 81 hero line-grid.
   One implementation for the whole app. The b44 heroes in the shell
   (greatz.html) and the header bands of all four workbenches (Proof Vault,
   OEIP, TEHRI, Quantum Workbench) all draw from this single engine: a
   drifting line grid + motes on a canvas behind the content, in the app's
   accent (#3DB8F5) at low opacity. Lines only — the old animated gradient
   (b44flow) stays OFF by the owner's ruling.

   Performance & taste rules baked in:
   - ONE requestAnimationFrame loop per document, however many canvases.
   - The loop pauses while the document is hidden.
   - devicePixelRatio is capped at 2.
   - prefers-reduced-motion: one static frame is drawn, never a loop.
   - Canvases removed from the document are dropped from the registry.
   - Decoration only: the canvas is pointer-events:none (CSS) and this
     engine reads and writes no app state and no record.

   Usage: mark a band with class "fg-mhead" and put
   <canvas class="fg-mcv" aria-hidden="true"></canvas> as its first child
   (the shell's .b44-hero / canvas.b44-cv is picked up too). The engine
   auto-attaches on load and watches for later insertions, so views the
   shell renders in place are covered without per-view wiring. */
(function () {
  'use strict';
  if (window.FGMotion) return;

  var SEL = 'canvas.fg-mcv, canvas.b44-cv';
  var live = new Map(); /* canvas -> {ctx, w, h, d} */
  var running = false;

  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function reduced() { return !!(mq && mq.matches); }
  function dpr() { return Math.min(window.devicePixelRatio || 1, 2); }

  function size(cv, st) {
    var d = dpr();
    var w = cv.offsetWidth || 300, h = cv.offsetHeight || 120;
    var W = Math.max(1, Math.round(w * d)), H = Math.max(1, Math.round(h * d));
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    st.w = w; st.h = h; st.d = d;
  }

  /* The motif, exactly as the Keystone 81 hero drew it: slanted vertical
     lines drifting sideways, a horizontal rule grid, and drifting motes. */
  function draw(cv, st, t) {
    var ctx = st.ctx;
    if (!ctx) return;
    size(cv, st);
    var W = st.w, H = st.h;
    ctx.setTransform(st.d, 0, 0, st.d, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(61,184,245,0.16)';
    ctx.lineWidth = 1;
    var gap = 34, off = (t * 12) % gap;
    ctx.beginPath();
    for (var x = -gap + off; x < W + gap; x += gap) { ctx.moveTo(x, 0); ctx.lineTo(x + 26, H); }
    for (var y = 0; y < H + gap; y += gap) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    ctx.stroke();
    ctx.fillStyle = 'rgba(61,184,245,0.5)';
    for (var i = 0; i < 14; i++) {
      var px = (Math.sin(i * 12.9898 + t * 0.35) * 0.5 + 0.5) * W;
      var py = (Math.cos(i * 78.233 + t * 0.27) * 0.5 + 0.5) * H;
      ctx.fillRect(px, py, 2, 2);
    }
  }

  function loop() {
    if (document.hidden || reduced()) { running = false; return; }
    var t = Date.now() / 1000;
    live.forEach(function (st, cv) {
      if (!document.body || !document.body.contains(cv)) { live.delete(cv); return; }
      draw(cv, st, t);
    });
    if (live.size) { requestAnimationFrame(loop); running = true; }
    else running = false;
  }
  function kick() {
    if (running || reduced()) return;
    if (typeof requestAnimationFrame !== 'function') return;
    running = true;
    requestAnimationFrame(loop);
  }

  function attach(cv) {
    if (!cv || live.has(cv)) return;
    if (typeof CanvasRenderingContext2D === 'undefined') return; /* headless/test DOM — CSS still applies */
    var ctx = null;
    try { ctx = cv.getContext('2d'); } catch (e) { ctx = null; }
    if (!ctx) return;
    var st = { ctx: ctx, w: 0, h: 0, d: 1 };
    live.set(cv, st);
    if (reduced()) draw(cv, st, 0); /* one static frame, no loop */
    else kick();
  }

  function scan(root) {
    var r = root || document;
    if (!r || !r.querySelectorAll) return;
    var n = r.querySelectorAll(SEL);
    for (var i = 0; i < n.length; i++) attach(n[i]);
  }

  document.addEventListener('visibilitychange', function () { if (!document.hidden) kick(); });

  /* The shell re-renders views in place — pick up canvases as they land. */
  var pend = false;
  function observe() {
    if (!window.MutationObserver || !document.body) return;
    var mo = new MutationObserver(function () {
      if (pend) return;
      pend = true;
      setTimeout(function () { pend = false; scan(document); }, 60);
    });
    mo.observe(document.body, { childList: true, subtree: true });
  }

  function init() { scan(document); observe(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();

  window.FGMotion = { scan: scan, attach: attach, version: 1 };
})();
