/* StorySpark candles: real flickering candles for romance and dark romance stories. Tap a candle to blow it out, tap again to light it.
   When every candle is out the room goes dark and the page is quiet; a lit candle warms the whole page. */
(function () {
  'use strict';
  var html = document.documentElement, KEYS = { romance: 1, romance2: 1, darkromance: 1 };
  var cv, cx, W = 0, H = 0, dpr = 1, candles = [], smoke = [], raf = 0, last = 0, shown = false, hintShown = false, AC = null;
  var tileGenre = '';
  document.addEventListener('click', function (e) { var t = e.target && e.target.closest && e.target.closest('[data-genre]'); if (t) tileGenre = t.getAttribute('data-genre') || ''; }, true);
  function story() { var s = document.getElementById('s-story'); return s && !s.hidden; }
  function genre() { var g = tileGenre; if (!g) { var st = window.SSScene && SSScene._state; g = (st && (st.locked || st.key)) || ''; } return g; }
  function wanted() { return story() && !!KEYS[genre()] && html.getAttribute('data-tier') !== 'tiny'; }
  function sfxOn() { try { return localStorage.getItem('storyspark:sfx') !== 'off'; } catch (e) { return true; } }
  function audio() { try { var C = window.AudioContext || window.webkitAudioContext; if (!AC && C) AC = new C(); if (AC && AC.state === 'suspended') AC.resume(); } catch (e) { AC = null; } return AC; }
  function noise(dur) { var n = Math.floor(AC.sampleRate * dur), b = AC.createBuffer(1, n, AC.sampleRate), d = b.getChannelData(0); for (var i = 0; i < n; i++) d[i] = Math.random() * 2 - 1; var s = AC.createBufferSource(); s.buffer = b; return s; }
  function sndBlow() {
    if (!sfxOn() || !audio()) return; var t = AC.currentTime, s = noise(.7), f = AC.createBiquadFilter(), g = AC.createGain(); f.type = 'bandpass'; f.Q.value = .7;
    f.frequency.setValueAtTime(900, t); f.frequency.exponentialRampToValueAtTime(380, t + .5); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .06); g.gain.exponentialRampToValueAtTime(.0001, t + .6);
    s.connect(f); f.connect(g); g.connect(AC.destination); s.start(t); s.stop(t + .7);
    var s2 = noise(.4), f2 = AC.createBiquadFilter(), g2 = AC.createGain(); f2.type = 'highpass'; f2.frequency.value = 5200; g2.gain.setValueAtTime(0, t + .3); g2.gain.linearRampToValueAtTime(.05, t + .32); g2.gain.exponentialRampToValueAtTime(.0001, t + .6); s2.connect(f2); f2.connect(g2); g2.connect(AC.destination); s2.start(t); s2.stop(t + .5);
  }
  function sndLight() {
    if (!sfxOn() || !audio()) return; var t = AC.currentTime, s = noise(.3), f = AC.createBiquadFilter(), g = AC.createGain(); f.type = 'highpass'; f.frequency.value = 2400;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.12, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + .18); g.gain.linearRampToValueAtTime(.05, t + .2); g.gain.exponentialRampToValueAtTime(.0001, t + .28); s.connect(f); f.connect(g); g.connect(AC.destination); s.start(t); s.stop(t + .3);
  }
  function layout() {
    W = window.innerWidth; H = window.innerHeight; dpr = Math.min(2, window.devicePixelRatio || 1); cv.width = W * dpr; cv.height = H * dpr; cx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var old = candles.map(function (c) { return c.on; }), m = W < 700, sc = m ? .8 : 1.1;
    var def = m ? [[.93, 1, 74], [.82, 1, 52], [.72, 1, 40]] : [[.96, 1, 96], [.915, 1, 70], [.88, 1, 52], [.035, 1, 84], [.075, 1, 58]];
    var base = H - (m ? 72 : 36);
    candles = def.map(function (d, i) { var h = d[2] * sc; var left = d[0] < .5; var by = left ? Math.min(base, H * .8) : base; return { x: d[0] * W, by: by + (i % 2 ? 4 : 0), h: h, w: 15 * sc, on: old[i] === undefined ? true : old[i], lit: old[i] === false ? 0 : 1, ph: Math.random() * 9, sc: sc }; });
  }
  function tip(c) { return { x: c.x, y: c.by - c.h - 14 * c.sc }; }
  function smokeAt(c) { var p = tip(c); for (var i = 0; i < 16; i++) smoke.push({ x: p.x, y: p.y + 4, vx: (Math.random() - .5) * 8, vy: -(14 + Math.random() * 22), r: 2 + Math.random() * 3, life: 0, max: 2.4 + Math.random() * 1.8, ph: Math.random() * 6, d: i * .05 }); }
  function drawCandle(c, t) {
    var x = c.x, b = c.by, h = c.h, w = c.w, p = tip(c), f = c.lit;
    if (f > .01) { // glow on the page
      var fl = 1 + .07 * Math.sin(t * 11 + c.ph) + .05 * Math.sin(t * 23 + c.ph * 2) + (Math.random() - .5) * .05, R = (170 + 60 * f) * c.sc * fl;
      cx.globalCompositeOperation = 'lighter'; var gl = cx.createRadialGradient(p.x, p.y, 0, p.x, p.y, R); gl.addColorStop(0, 'rgba(255,170,90,' + (.26 * f).toFixed(3) + ')'); gl.addColorStop(.4, 'rgba(255,120,50,' + (.1 * f).toFixed(3) + ')'); gl.addColorStop(1, 'rgba(255,90,30,0)');
      cx.fillStyle = gl; cx.fillRect(p.x - R, p.y - R, R * 2, R * 2); cx.globalCompositeOperation = 'source-over';
    }
    // pool of light on the wax top and the body
    var g = cx.createLinearGradient(x - w / 2, 0, x + w / 2, 0); g.addColorStop(0, '#b79f82'); g.addColorStop(.35, '#f3e7d2'); g.addColorStop(.7, '#e2d1b4'); g.addColorStop(1, '#a8906f');
    cx.fillStyle = g; cx.beginPath(); cx.moveTo(x - w / 2, b); cx.lineTo(x - w / 2, b - h + 4); cx.quadraticCurveTo(x - w / 2, b - h, x, b - h); cx.quadraticCurveTo(x + w / 2, b - h, x + w / 2, b - h + 4); cx.lineTo(x + w / 2, b); cx.closePath(); cx.fill();
    if (f > .01) { var tg = cx.createLinearGradient(0, b - h, 0, b - h + 26); tg.addColorStop(0, 'rgba(255,190,110,' + (.55 * f).toFixed(2) + ')'); tg.addColorStop(1, 'rgba(255,190,110,0)'); cx.fillStyle = tg; cx.fillRect(x - w / 2, b - h, w, 26); }
    cx.fillStyle = '#2a1d16'; cx.fillRect(x - 1, b - h - 11 * c.sc, 2, 11 * c.sc);
    if (f > .02) { // flame
      var wob = Math.sin(t * 9 + c.ph) * 1.6 * c.sc + Math.sin(t * 19 + c.ph * 3) * .8 * c.sc, hh = 26 * c.sc * f * (1 + .1 * Math.sin(t * 14 + c.ph)), ww = 7 * c.sc * (.7 + .3 * f), y0 = b - h - 9 * c.sc;
      cx.save(); cx.globalCompositeOperation = 'lighter';
      var fg = cx.createRadialGradient(x, y0 - hh * .3, 0, x, y0 - hh * .3, hh * .8); fg.addColorStop(0, 'rgba(255,248,215,' + (.98 * f).toFixed(2) + ')'); fg.addColorStop(.35, 'rgba(255,196,96,' + (.9 * f).toFixed(2) + ')'); fg.addColorStop(1, 'rgba(255,100,20,0)');
      cx.fillStyle = fg; cx.beginPath(); cx.moveTo(x, y0); cx.bezierCurveTo(x - ww * 1.2, y0 - hh * .2, x - ww * .8 + wob * .3, y0 - hh * .75, x + wob, y0 - hh); cx.bezierCurveTo(x + ww * .8 + wob * .3, y0 - hh * .75, x + ww * 1.2, y0 - hh * .2, x, y0); cx.fill();
      cx.fillStyle = 'rgba(70,110,255,' + (.35 * f).toFixed(2) + ')'; cx.beginPath(); cx.ellipse(x, y0 - ww * .5, ww * .35, ww * .6, 0, 0, 6.3); cx.fill(); cx.restore();
    }
  }
  function frame(now) {
    raf = requestAnimationFrame(frame); var t = now / 1000, dt = Math.min(.05, (now - last) / 1000 || .016); last = now;
    if (!wanted()) { if (shown) { shown = false; cv.style.opacity = 0; html.classList.remove('rc-dark'); } return; }
    if (!shown) { shown = true; cv.style.opacity = 1; if (!hintShown) { hintShown = true; hint(); } }
    cx.clearRect(0, 0, W, H);
    var any = false; candles.forEach(function (c) { c.lit += ((c.on ? 1 : 0) - c.lit) * Math.min(1, dt * (c.on ? 7 : 9)); if (c.lit < .01) c.lit = 0; if (c.on) any = true; drawCandle(c, t); });
    html.classList.toggle('rc-dark', !any);
    for (var i = smoke.length - 1; i >= 0; i--) { var s = smoke[i]; s.life += dt; if (s.life < s.d) continue; var k = (s.life - s.d) / s.max; if (k >= 1) { smoke.splice(i, 1); continue; } s.x += (s.vx + Math.sin(t * 2 + s.ph) * 9) * dt; s.y += s.vy * dt; s.vy *= .992; var a = (1 - k) * .22 * Math.min(1, k * 6); cx.fillStyle = 'rgba(210,200,195,' + a.toFixed(3) + ')'; cx.beginPath(); cx.arc(s.x, s.y, s.r * (1 + k * 4), 0, 6.3); cx.fill(); }
  }
  var hintEl, hintT = 0;
  function hint() {
    if (!hintEl) { hintEl = document.createElement('div'); hintEl.id = 'rc-candle-hint'; hintEl.setAttribute('role', 'status'); document.body.appendChild(hintEl); }
    hintEl.textContent = genre() === 'darkromance' ? 'Tap a candle to blow it out. Tap again to light it.' : 'Tap a candle to blow it out.'; hintEl.classList.add('on'); clearTimeout(hintT); hintT = setTimeout(function () { hintEl.classList.remove('on'); }, 5200);
  }
  function hit(e) {
    if (!shown) return; var tg = e.target; if (tg && tg.closest && tg.closest('button,a,input,textarea,select,summary,label,#rd-dock,.tile,.ss-tile')) return;
    var q = e.touches ? e.touches[0] : e; if (!q) return; var best = -1, bd = 1e9;
    candles.forEach(function (c, i) { var p = tip(c), cy = (p.y + c.by) / 2, d = Math.min(Math.hypot(p.x - q.clientX, p.y - q.clientY), Math.hypot(c.x - q.clientX, cy - q.clientY)); if (d < bd) { bd = d; best = i; } });
    if (best < 0 || bd > Math.max(46, 54 * candles[best].sc)) return;
    var c = candles[best]; c.on = !c.on; if (c.on) sndLight(); else { smokeAt(c); sndBlow(); }
    if (!c.on && candles.every(function (k) { return !k.on; })) { hintEl && hintEl.classList.remove('on'); }
  }
  function init() {
    cv = document.createElement('canvas'); cv.id = 'rc-candles'; cv.setAttribute('aria-hidden', 'true'); document.body.appendChild(cv); cx = cv.getContext('2d'); layout();
    window.addEventListener('resize', layout); window.addEventListener('pointerdown', hit, true); raf = requestAnimationFrame(frame);
  }
  window.SSCandles = { _t: function () { return { candles: candles, get shown() { return shown; } }; } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
