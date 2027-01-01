/* ============================================================
   world.js — Daredevil's radar sense, as real physics.

   The page's own layout is rasterised into a grid of walls (every heading,
   paragraph, card, button and the husky). A 2-D wave equation then runs over
   that grid in WebAssembly (wave.wat, SIMD, ~2 billion cell-updates a second).
   Pings reflect off your content, bend round corners, interfere, and light up
   the outlines of whatever they touch, and the map fades like an afterimage.

     click ........ one ping          hold ......... a continuous speaker (pitch follows height)
     move fast .... a faint wake      scroll ....... footsteps
     [sense: off] .. switches all of this off (remembered)

   Nothing here touches a server. Everything is computed on your device.
   ============================================================ */
(function () {
    "use strict";
    var root = document.documentElement, cv = document.getElementById("world");
    if (!cv || !window.WebAssembly) return;
    var reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    var ctx = cv.getContext("2d");
    var mc = document.createElement("canvas"), mx = mc.getContext("2d", { willReadFrequently: true });

    var SOLID = ".header-name,header nav a,.theme-switcher,.terminal-header,main h2,main h3,main h4,main .btn,main a.button,main figure,main img," +
                ".card,.project,.cert,.badge,#thomas svg,#thomas-controls,footer p";
    var K = 0.45, BASE_DAMP = 0.9966;

    var mem = new WebAssembly.Memory({ initial: 1 }), ex = null;
    var W = 0, H = 0, n = 0, cell = 3, P = {}, F = {}, img = null;
    var prev, cur, dirty = true, running = false, frames = 0, sub = 5, eyes = false, lastTf = "", scrolling = 0;
    var senseOn = true, holds = {}, mouse = { x: innerWidth / 2, y: innerHeight / 2, t: 0 }, heartTimer = 0, lastFoot = 0, lastInput = performance.now();

    /* ── sound (off until asked: needs a click anyway) ──────── */
    var ac = null, soundOn = false, lastPing = 0, lastEcho = 0;
    function blip(f0, f1, dur, gain) {
        if (!soundOn || !ac) return;
        var t = ac.currentTime, o = ac.createOscillator(), g = ac.createGain();
        o.type = "sine"; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(f1, 40), t + dur);
        g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(ac.destination); o.start(t); o.stop(t + dur + 0.02);
    }

    /* ── grid, memory, walls ────────────────────────────────── */
    function layout() {
        var cap = innerWidth < 700 ? 90000 : 170000;
        cell = Math.max(3, Math.sqrt(innerWidth * innerHeight / cap));
        W = Math.max(14, Math.round(innerWidth / cell / 4) * 4 + 2); H = Math.max(10, Math.round(innerHeight / cell));
        n = W * H;
        var need = Math.ceil((n * 4 * 6) / 65536) + 1;
        if (mem.buffer.byteLength / 65536 < need) mem.grow(need - mem.buffer.byteLength / 65536);
        var o = 0; function take() { var p = o; o += n * 4; return p; }
        P = { a: take(), b: take(), d: take(), g: take(), e: take(), o: take() };
        new Uint8Array(mem.buffer, 0, o).fill(0);      // fresh buffers must start at zero: old pixels reinterpreted as floats can be NaN
        F = { a: new Float32Array(mem.buffer, P.a, n), b: new Float32Array(mem.buffer, P.b, n), d: new Float32Array(mem.buffer, P.d, n),
              g: new Float32Array(mem.buffer, P.g, n), e: new Float32Array(mem.buffer, P.e, n) };
        prev = "a"; cur = "b";
        cv.width = W; cv.height = H; mc.width = W; mc.height = H;
        img = new ImageData(new Uint8ClampedArray(mem.buffer, P.o, n * 4), W, H);
        dirty = true;
    }

    function rasterize() {
        mx.clearRect(0, 0, W, H); mx.fillStyle = "#000";
        var els = document.querySelectorAll(SOLID), vw = innerWidth, vh = innerHeight, i, r, el;
        for (i = 0; i < els.length; i++) {
            el = els[i]; if (el.hidden) continue;
            r = el.getBoundingClientRect();
            if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.top > vh || r.right < 0 || r.left > vw) continue;
            mx.fillRect(r.left / cell, r.top / cell, r.width / cell, r.height / cell);
        }
        var d = mx.getImageData(0, 0, W, H).data, solid = new Uint8Array(n), x, y, idx, sp, dd, dist;
        for (i = 0; i < n; i++) solid[i] = d[i * 4 + 3] > 127 ? 1 : 0;
        var A = F[prev], B = F[cur];
        for (y = 0; y < H; y++) for (x = 0; x < W; x++) {
            idx = y * W + x;
            dist = Math.min(x, y, W - 1 - x, H - 1 - y); sp = dist >= 12 ? 1 : 0.88 + 0.12 * dist / 12;
            if (solid[idx]) { F.d[idx] = 0; F.e[idx] = 0; A[idx] = 0; B[idx] = 0; }
            else {
                F.d[idx] = BASE_DAMP * sp;
                F.e[idx] = (x > 0 && solid[idx - 1]) || (x < W - 1 && solid[idx + 1]) || (y > 0 && solid[idx - W]) || (y < H - 1 && solid[idx + W]) ? 1 : 0;
            }
        }
        dirty = false;
    }

    /* ── sources ────────────────────────────────────────────── */
    function active() { return senseOn && root.classList.contains("dark-mode"); }      // fire only in the dark
    function ping(px, py, amp, rad) {
        if (!active() || !isFinite(px) || !isFinite(py) || !isFinite(amp)) return;
        var cx = px / cell, cy = py / cell, r = rad || 3, A = F[prev], B = F[cur], x, y, i, g;
        if (F.d[Math.min(H - 2, Math.max(1, Math.round(cy))) * W + Math.min(W - 2, Math.max(1, Math.round(cx)))] === 0) {     // landed inside a wall: slide to the nearest open air
            var found = false, rr, a2, tx, ty;
            for (rr = 2; rr < 60 && !found; rr += 2) for (a2 = 0; a2 < 16; a2++) {
                tx = Math.round(cx + rr * Math.cos(a2 * 0.3927)); ty = Math.round(cy + rr * Math.sin(a2 * 0.3927));
                if (tx > 0 && ty > 0 && tx < W - 1 && ty < H - 1 && F.d[ty * W + tx] !== 0) { cx = tx; cy = ty; found = true; break; }
            }
        }
        for (y = Math.max(1, Math.floor(cy - r * 3)); y <= Math.min(H - 2, Math.ceil(cy + r * 3)); y++)
            for (x = Math.max(1, Math.floor(cx - r * 3)); x <= Math.min(W - 2, Math.ceil(cx + r * 3)); x++) {
                i = y * W + x; if (F.d[i] === 0) continue;
                g = amp * Math.exp(-((x - cx) * (x - cx) + (y - cy) * (y - cy)) / (r * r)); A[i] += g; B[i] += g;
            }
        lastPing = performance.now(); wake();
    }
    function listenerCell() { return Math.min(H - 2, Math.max(1, Math.round(mouse.y / cell))) * W + Math.min(W - 2, Math.max(1, Math.round(mouse.x / cell))); }

    /* ── main loop ──────────────────────────────────────────── */
    function frame(now) {
        if (!running) return;
        requestAnimationFrame(frame);
        var tf = document.getElementById("thomas"); tf = tf ? tf.style.transform : "";
        if (tf !== lastTf) { lastTf = tf; dirty = true; }
        if (dirty) rasterize();
        var t0 = performance.now(), s, k, hk, B, h;
        for (s = 0; s < sub; s++) {
            B = F[cur];
            for (hk in holds) { h = holds[hk]; h.ph += h.om; var i0 = h.idx; if (F.d[i0] !== 0) B[i0] += 0.34 * Math.sin(h.ph); }
            ex.step(P[prev], P[cur], P.d, W, H, K);
            var tmp = prev; prev = cur; cur = tmp;
        }
        var light = !root.classList.contains("dark-mode");
        ex.render(P[cur], P.g, P.e, P.o, n, W, 0.972, (innerWidth < 769 ? 4.6 : 3.4) * (light ? 1.25 : 1), light ? 1 : 0);
        ctx.putImageData(img, 0, 0);
        var dt = performance.now() - t0; frames++;
        if (dt > 6 && sub > 2) sub--; else if (dt < 2 && sub < 6 && frames % 30 === 0) sub++;
        if (soundOn && now - lastEcho > 90) {                                   // hear the echoes arrive at the cursor
            var a = Math.abs(F[cur][listenerCell()]);
            if (a > 0.05) { lastEcho = now; blip(160 + 700 * Math.exp(-(now - lastPing) / 1400), 90, 0.06, Math.min(0.16, a * 0.35)); }
        }
        if (frames % 24 === 0 && !Object.keys(holds).length && now - lastPing > 800 && !scrolling) {      // nothing moving? go to sleep
            var pk = 0, B2 = F[cur], G = F.g, q; for (q = 0; q < n; q += 7) { var v = Math.abs(B2[q]); if (v > pk) pk = v; if (G[q] > pk) pk = G[q]; }
            if (pk < 0.004) { running = false; ex.render(P[cur], P.g, P.e, P.o, n, W, 0, 1, 0); ctx.clearRect(0, 0, W, H); }
        }
    }
    ["pointerdown", "pointermove", "keydown", "touchstart"].forEach(function (t) { addEventListener(t, function () { lastInput = performance.now(); }, { passive: true, capture: true }); });
    addEventListener("scroll", function () { lastInput = performance.now(); }, { passive: true, capture: true });
    function wake() { if (active() && !running && ex && !document.hidden) { running = true; requestAnimationFrame(frame); } }

    /* ── input ──────────────────────────────────────────────── */
    addEventListener("pointerdown", function (e) {
        mouse.x = e.clientX; mouse.y = e.clientY;
        ping(e.clientX, e.clientY, 1.7, 3); blip(1500, 380, 0.09, 0.12);
        var id = e.pointerId, om = 0.22 + 0.75 * (1 - e.clientY / innerHeight);
        holds[id] = { ph: 0, om: om, idx: listenerCell(), timer: setTimeout(function () { if (holds[id]) holds[id].on = true; }, 0) };
        wake();
    });
    ["pointerup", "pointercancel"].forEach(function (t) { addEventListener(t, function (e) { delete holds[e.pointerId]; }); });
    addEventListener("pointermove", function (e) {
        var now = performance.now(), dx = e.clientX - mouse.x, dy = e.clientY - mouse.y, dt = Math.max(now - mouse.t, 1);
        mouse.x = e.clientX; mouse.y = e.clientY;
        var h = holds[e.pointerId]; if (h) { h.idx = listenerCell(); h.om = 0.22 + 0.75 * (1 - e.clientY / innerHeight); }
        if (!reduced && Math.hypot(dx, dy) / dt > 0.25 && now - mouse.t > 28) { ping(e.clientX, e.clientY, 0.16 + Math.min(0.5, Math.hypot(dx, dy) / dt * 0.12), 2.2); mouse.t = now; }
        else if (now - mouse.t > 200) mouse.t = now;
    }, { passive: true });
    addEventListener("scroll", function () {
        dirty = true; wake(); scrolling = performance.now();
        if (!reduced && performance.now() - lastFoot > 320) { lastFoot = performance.now(); ping(mouse.x, mouse.y, 0.45, 2.5); }
        setTimeout(function () { if (performance.now() - scrolling > 400) scrolling = 0; }, 450);
    }, { passive: true, capture: true });      // capture: this page scrolls inside .terminal-body, not the window
    var rz = 0;
    addEventListener("resize", function () { clearTimeout(rz); rz = setTimeout(function () { layout(); wake(); }, 150); });
    if (window.ResizeObserver) new ResizeObserver(function () { dirty = true; wake(); }).observe(document.body);
    new MutationObserver(function () {
        if (!active()) { running = false; holds = {}; ctx.clearRect(0, 0, W, H); } else { dirty = true; wake(); }
    }).observe(root, { attributes: true, attributeFilter: ["class"] });
    document.addEventListener("visibilitychange", function () { if (document.hidden) running = false; else wake(); });
    document.addEventListener("thomas-bark", function (e) { var r = e.detail; if (r) ping(r.left + r.width * .75, r.top + r.height * .3, 1.1, 3); });

    /* the heartbeat: Daredevil can hear it. It comes from the red button. */
    function beat() {
        clearTimeout(heartTimer);
        if (active() && !document.hidden && !reduced && performance.now() - lastInput < 45000) {      // after 45 s of nobody there, stop beating so the page can sleep
            var rb = document.querySelector(".terminal-button.red"), r = rb && rb.getBoundingClientRect(), x, y;
            if (r && r.bottom > 0 && r.top < innerHeight) { x = r.left + r.width / 2; y = r.top + r.height / 2; }
            else { x = innerWidth * (.25 + Math.random() * .5); y = innerHeight * (.3 + Math.random() * .4); }
            ping(x, y, 1.7, 4); setTimeout(function () { ping(x, y, 1.1, 4); }, 190); blip(70, 45, 0.12, 0.2);
        }
        heartTimer = setTimeout(beat, 4200);
    }

    /* the sense switch: remembered between visits */
    var senseBtn = document.getElementById("sense-toggle");
    function setSense(on) {
        senseOn = on; root.classList.toggle("sense-off", !on);
        senseBtn.textContent = on ? "sense: on" : "sense: off"; senseBtn.setAttribute("aria-pressed", String(on));
        try { localStorage.setItem("sense", on ? "on" : "off"); } catch (e) { /* private mode */ }
        if (on) { dirty = true; wake(); ping(innerWidth * .5, innerHeight * .4, 1.5, 4); }
        else { running = false; holds = {}; ctx.clearRect(0, 0, W, H); }
    }
    senseBtn.addEventListener("click", function () { setSense(!senseOn); });
    if (root.classList.contains("sense-off")) {       // decided before first paint by the script in <head>
        senseOn = false; senseBtn.textContent = "sense: off"; senseBtn.setAttribute("aria-pressed", "false");
    }

    /* ── boot ───────────────────────────────────────────────── */
    layout();
    fetch("wave.wasm").then(function (r) { if (!r.ok) throw new Error("wave.wasm"); return r.arrayBuffer(); })
        .then(function (b) { return WebAssembly.instantiate(b, { env: { mem: mem } }); })
        .then(function (res) {
            ex = res.instance.exports;
            root.classList.add("world-on");
            setTimeout(function () { ping(innerWidth * .5, innerHeight * .28, 1.3, 4); beat(); }, 700);
            if (!senseOn) running = false;        // the world announces itself
        })
        .catch(function (err) { console.warn("world failed:", err); setSense(false); });
})();
