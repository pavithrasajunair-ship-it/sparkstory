/* StorySpark immersive reader.
   While a story is open:
   - the paragraph you are reading lights up and its words arrive one by one
   - the page reacts to what the story says: rain, thunder, fog, snow, fire, petals, fireflies, a racing heart, a shaking floor
   - an optional ambient soundtrack (made in the browser, no files) follows the same words
   - a hairline shows progress, the camera drifts closer as the story builds, and "The End" fades in
   Everything is switched off by the "Immersive" button, and the movement stops for people who ask for reduced motion.
   analyse(text) is the only logic that reads the story; it is pure so tests can run it in Node. */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- what a paragraph feels like */
  var RULES = [
    ['storm',  /\b(thunder\w*|lightning|storm\w*|tempest|hurricane|gale)\b/gi],
    ['rain',   /\b(rain\w*|drizzl\w*|downpour|pouring|puddles?|rainy|soaked|dripping|umbrellas?)\b/gi],
    ['fog',    /\b(fog\w*|mist\w*|haze|hazy|smoke|smoky|ghost\w*|haunt\w*|eerie|cobweb\w*|veil\w*|murk\w*|gloom\w*)\b/gi],
    ['snow',   /\b(snow\w*|frost\w*|blizzard|winter|icy|ice|freezing|frozen|flurr\w*|chilly)\b/gi],
    ['ember',  /\b(fires?|fired|fireplace|firelight|flames?|burn\w*|torch\w*|candles?|candlelight|embers?|lantern\w*|hearth|campfire|bonfire|blaze|blazing|flicker\w*|dragon\w*|lava)\b/gi],
    ['fly',    /\b(magic\w*|spells?|glow\w*|firefl\w+|stars?|starlight|starry|enchant\w*|wish\w*|fairy|fairies|shimmer\w*|sparkl\w*|twinkl\w*|moonlight|moon|night sky|lullaby)\b/gi],
    ['petal',  /\b(petals?|roses?|blossoms?|leaf|leaves|autumn|breeze|winds?|windy|flowers?|garden|meadow|gust\w*)\b/gi],
    ['beat',   /\b(heart\w*|pulse|pound\w*|terrif\w*|afraid|dread\w*|fear\w*|panic\w*|trembl\w*|shiver\w*|breath\w*|frighten\w*|scream\w*|kiss\w*|trembling|nervous\w*)\b/gi],
    ['shake',  /\b(boom\w*|crash\w*|explo\w*|slam\w*|earthquake|thud\w*|collaps\w*|shatter\w*|rumbl\w*|roar\w*|stomp\w*)\b/gi],
    ['sea',    /\b(sea|ocean|waves?|shore|beach|harbou?r|tide|ship|sail\w*|river|lake|waterfall)\b/gi],
    ['night',  /\b(night|midnight|dark|dusk|moonlit|crickets?|forest|woods|owl|bedtime|asleep|sleepy)\b/gi]
  ];
  var LEVEL = { storm: 1, rain: 1, fog: 1, snow: 1, ember: 1, fly: 1, petal: 1, beat: 1, shake: 1, sea: 1, night: 1 };
  /* what each kind of story feels like when the words say nothing in particular */
  var BASE = {
    horror: { fog: .3, night: .5 }, darkromance: { ember: .3, night: .3 }, romance: { petal: .22, night: .15 },
    fantasy: { fly: .35 }, mystery: { rain: .22, fog: .12, night: .4 }, thriller: { rain: .16, night: .4 },
    adventure: { petal: .12 }, scifi: { fly: .3 }, bedtime: { fly: .35, night: .4 }, fairy: { fly: .35 }, drama: { rain: .1 }, humor: {}, 'default': {}
  };
  function analyse(text, genre) {
    var out = {}, k, i, m, n;
    for (k in LEVEL) out[k] = 0;
    var base = BASE[genre] || BASE['default']; for (k in base) out[k] = base[k];
    var t = String(text || '');
    for (i = 0; i < RULES.length; i++) {
      m = t.match(RULES[i][1]); n = m ? m.length : 0;
      if (n) out[RULES[i][0]] = Math.max(out[RULES[i][0]], Math.min(1, .55 + .2 * (n - 1)));
    }
    if (out.storm) { out.rain = Math.max(out.rain, .85); out.night = Math.max(out.night, .3); }
    if (out.rain > .5) out.night = Math.min(out.night, .1);
    return out;
  }
  /* weather lingers a little: the next paragraph keeps 60% of what came before, so rain does not stop dead */
  function blend(prev, now) {
    var out = {}, k, v;
    for (k in now) { v = Math.max(now[k], (prev[k] || 0) * .6); out[k] = v < .12 ? 0 : v; }
    out.shake = now.shake; out.beat = Math.max(now.beat, (prev.beat || 0) * .3 < .12 ? 0 : (prev.beat || 0) * .3);
    return out;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = { analyse: analyse, blend: blend, RULES: RULES };
  if (typeof document === 'undefined') return;

  /* ---------------------------------------------------------------- setup */
  var $ = function (id) { return document.getElementById(id); };
  var html = document.documentElement;
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var KEY_ON = 'storyspark:immersive', KEY_AMB = 'storyspark:ambient', KEY_HINT = 'storyspark:immersive-hint';
  function get(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } }
  function put(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  var immersive = get(KEY_ON, 'on') !== 'off', ambient = get(KEY_AMB, 'off') === 'on';
  var oldCount = -1, sec, bodyEl, paras = [], idx = -1, reading = false, raf = 0, ticking = false;
  var targets = analyse('', 'default'), tops = {}, lastGenre = '';

  function genre() { var s = window.SSScene && SSScene._state; return (s && (s.locked || s.key)) || 'default'; }
  function tier() { return html.getAttribute('data-tier') || ''; }

  /* ---------------------------------------------------------------- controls */
  var dock, btnI, btnA, toast, bar, flashEl, pulseEl, tint, fx, ctx2d, root, toastT = 0;
  function mkBtn(label, on, fn) {
    var b = document.createElement('button'); b.type = 'button'; b.className = 'rd-btn'; b.textContent = label; b.setAttribute('aria-pressed', on ? 'true' : 'false'); b.addEventListener('click', fn); return b;
  }
  function say(msg) { if (!toast) return; toast.textContent = msg; toast.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { toast.classList.remove('on'); }, 5200); }
  function build() {
    if (dock) return;
    dock = document.createElement('div'); dock.id = 'rd-dock'; dock.setAttribute('role', 'group'); dock.setAttribute('aria-label', 'Reading experience');
    btnI = mkBtn('Immersive', immersive, function () { setImmersive(!immersive); });
    btnA = mkBtn('Ambient sound', ambient, function () { setAmbient(!ambient); });
    dock.appendChild(btnI); dock.appendChild(btnA); document.body.appendChild(dock);
    toast = document.createElement('div'); toast.id = 'rd-toast'; toast.setAttribute('role', 'status'); document.body.appendChild(toast);
    bar = document.createElement('div'); bar.id = 'rd-bar'; bar.setAttribute('aria-hidden', 'true'); document.body.appendChild(bar);
    flashEl = document.createElement('div'); flashEl.id = 'rd-flash'; flashEl.setAttribute('aria-hidden', 'true'); document.body.appendChild(flashEl);
    pulseEl = document.createElement('div'); pulseEl.id = 'rd-pulse'; pulseEl.setAttribute('aria-hidden', 'true'); document.body.appendChild(pulseEl);
  }
  function layers() {
    root = $('ss-scene'); if (!root || fx) return;
    tint = document.createElement('div'); tint.id = 'rd-tint'; tint.setAttribute('aria-hidden', 'true');
    fx = document.createElement('canvas'); fx.id = 'rd-fx'; fx.setAttribute('aria-hidden', 'true');
    var vig = root.querySelector('.ss-vig'); root.insertBefore(fx, vig || null); root.insertBefore(tint, vig || null);
    ctx2d = fx.getContext('2d'); sizeFx();
  }
  var W = 0, H = 0, DPR = 1;
  function sizeFx() {
    if (!fx) return; DPR = Math.min(window.devicePixelRatio || 1, 1.5); W = window.innerWidth; H = window.innerHeight;
    fx.width = Math.round(W * DPR); fx.height = Math.round(H * DPR);
  }
  window.addEventListener('resize', function () { sizeFx(); });

  function setImmersive(v) {
    immersive = !!v; put(KEY_ON, immersive ? 'on' : 'off'); html.classList.toggle('rd-on', immersive); if (btnI) btnI.setAttribute('aria-pressed', immersive ? 'true' : 'false');
    if (immersive) { if (reading) { idx = -1; update(true); startLoop(); if (ambient) audioTargets(targets, false); } } else { stopLoop(); clearParas(); audioFade(); }
  }
  function setAmbient(v) {
    ambient = !!v; put(KEY_AMB, ambient ? 'on' : 'off'); if (btnA) btnA.setAttribute('aria-pressed', ambient ? 'true' : 'false');
    if (ambient) { if (audioStart()) audioTargets(targets, false); say('Ambient sound on. Turn your volume up a little.'); } else audioFade();
  }

  /* ---------------------------------------------------------------- paragraphs */
  function collect() { paras = [].slice.call(bodyEl.querySelectorAll('p')); }
  function clearParas() {
    paras.forEach(function (p) { p.classList.remove('rd-active', 'rd-next', 'rd-past', 'rd-live'); });
  }
  function wrap(p) {
    if (p.__rdw) return; p.__rdw = true;
    var walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, null), nodes = [], n, i = 0;
    while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach(function (tn) {
      var parts = tn.nodeValue.split(/(\s+)/), frag = document.createDocumentFragment();
      parts.forEach(function (w) {
        if (!w) return;
        if (/^\s+$/.test(w)) { frag.appendChild(document.createTextNode(w)); return; }
        var s = document.createElement('span'); s.className = 'rd-w'; s.style.setProperty('--i', Math.min(i++, 70)); s.textContent = w; frag.appendChild(s);
      });
      tn.parentNode.replaceChild(frag, tn);
    });
    p.__rdn = i;
  }
  function reveal(p, instant) {
    if (!p || p.__rdseen) return; wrap(p); p.__rdseen = true;
    if (instant || reduce) { p.classList.add('rd-seen'); return; }
    p.style.setProperty('--d', (idx <= 0 && !p.__rdfirst ? 650 : 0) + 'ms'); p.__rdfirst = true; p.classList.add('rd-live');
    setTimeout(function () { p.classList.add('rd-seen'); p.classList.remove('rd-live'); }, Math.min(70, p.__rdn || 0) * 26 + 1200 + 700);
  }

  var readLine = function () { return window.innerHeight * .44; };
  function update(force) {
    if (!reading || !paras.length) return;
    var line = readLine(), vh = window.innerHeight, i, r, next = paras.length - 1;
    for (i = 0; i < paras.length; i++) { r = paras[i].getBoundingClientRect(); if (r.bottom >= line) { next = i; break; } }
    var br = bodyEl.getBoundingClientRect(), p = (line - br.top) / Math.max(1, br.height); p = p < 0 ? 0 : p > 1 ? 1 : p;
    html.style.setProperty('--rd-p', p.toFixed(3));
    var lastR = paras[paras.length - 1].getBoundingClientRect(), end = $('rd-end'); if (end) end.classList.toggle('on', immersive && lastR.bottom < vh * .78);
    if (!immersive) return;
    if (next === idx && !force) return;
    var prev = idx; idx = next;
    for (i = 0; i < paras.length; i++) {
      var el = paras[i], c = el.classList;
      c.toggle('rd-active', i === idx); c.toggle('rd-next', i === idx + 1); c.toggle('rd-past', i < idx);
    }
    reveal(paras[idx], force && prev < 0 && idx > 0); wrap(paras[idx + 1] || paras[idx]);
    moment(paras[idx]);
  }
  function onScroll() { if (ticking) return; ticking = true; requestAnimationFrame(function () { ticking = false; update(false); }); }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);

  /* ---------------------------------------------------------------- the moment a paragraph becomes active */
  var beatT = 0, stormT = 0;
  function moment(p) {
    var g = genre(), now = analyse(p.textContent, g); lastGenre = g;
    targets = blend(targets, now); tops = now;
    audioTargets(targets, false);
    clearInterval(beatT);
    if (!reduce && now.beat >= .75) {
      var n = 0; beatPulse(); beatT = setInterval(function () { if (++n > 5) { clearInterval(beatT); return; } beatPulse(); }, 1100);
    }
    if (!reduce && now.shake >= .55 && sec) { sec.classList.remove('rd-shake'); void sec.offsetWidth; sec.classList.add('rd-shake'); buzz([90, 40, 160]); thud(); }
  }
  function beatPulse() { if (!pulseEl) return; pulseEl.classList.remove('go'); void pulseEl.offsetWidth; pulseEl.classList.add('go'); buzz([55, 95, 45]); thump(); }
  function buzz(pat) { try { if (!reduce && navigator.vibrate && tier() !== 'tiny') navigator.vibrate(pat); } catch (e) {} }
  function flash() { if (!flashEl || reduce) return; flashEl.classList.remove('go'); void flashEl.offsetWidth; flashEl.classList.add('go'); buzz([30, 50, 70]); setTimeout(thunder, 350 + Math.random() * 1400); }

  /* ---------------------------------------------------------------- particles */
  var parts = [], acc = {}, T = { rain: 0, snow: 0, fog: 0, ember: 0, fly: 0, petal: 0, dust: .5 }, sprites = {}, lastT = 0, nextBolt = 0;
  var CAP = { rain: 150, snow: 90, fog: 7, ember: 55, fly: 34, petal: 16, dust: 26 };
  var RATE = { rain: 240, snow: 45, fog: .45, ember: 22, fly: 7, petal: 3, dust: 4 };
  function glow(r, g, b) {
    var k = r + ',' + g + ',' + b; if (sprites[k]) return sprites[k];
    var c = document.createElement('canvas'); c.width = c.height = 64; var x = c.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(' + k + ',1)'); gr.addColorStop(.25, 'rgba(' + k + ',.55)'); gr.addColorStop(1, 'rgba(' + k + ',0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return (sprites[k] = c);
  }
  function fogSprite() {
    if (sprites.fog) return sprites.fog; var c = document.createElement('canvas'); c.width = c.height = 256; var x = c.getContext('2d'), gr = x.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(205,210,225,.55)'); gr.addColorStop(.5, 'rgba(190,195,215,.22)'); gr.addColorStop(1, 'rgba(190,195,215,0)'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256); return (sprites.fog = c);
  }
  var rnd = function (a, b) { return a + Math.random() * (b - a); };
  function accent() {
    var g = lastGenre; return g === 'fantasy' || g === 'scifi' ? [150, 220, 255] : g === 'horror' ? [190, 255, 190] : g === 'darkromance' ? [255, 190, 140] : [255, 236, 150];
  }
  function petalCol() { var g = lastGenre; return g === 'darkromance' ? '#a8112c' : g === 'romance' ? '#f2a0b6' : g === 'adventure' || g === 'fantasy' ? '#e0b44f' : '#e9c78a'; }
  function spawn(t) {
    var p = { t: t, ph: rnd(0, 6.28), life: 0 };
    if (t === 'rain') { p.x = rnd(-80, W + 80); p.y = -30; p.vy = rnd(950, 1500); p.vx = -190 - rnd(0, 120); p.l = rnd(14, 28); p.a = rnd(.18, .42); }
    else if (t === 'snow') { p.x = rnd(0, W); p.y = -10; p.vy = rnd(36, 90); p.vx = rnd(-18, 18); p.r = rnd(1, 3.2); p.a = rnd(.45, .9); }
    else if (t === 'fog') { p.x = rnd(-300, W * .6); p.y = rnd(H * .2, H * .95); p.vx = rnd(10, 26); p.vy = 0; p.r = rnd(280, 560); p.a = rnd(.07, .15); p.max = rnd(18, 30); }
    else if (t === 'ember') { p.x = rnd(0, W); p.y = H + 10; p.vy = -rnd(40, 120); p.vx = rnd(-20, 30); p.r = rnd(6, 16); p.max = rnd(4, 8); p.col = [255, rnd(120, 175) | 0, 50]; }
    else if (t === 'fly') { p.x = rnd(0, W); p.y = rnd(H * .25, H); p.vx = rnd(-14, 14); p.vy = rnd(-12, 8); p.r = rnd(8, 18); p.max = rnd(8, 16); p.col = accent(); }
    else if (t === 'petal') { p.x = rnd(-40, W * .5); p.y = rnd(-30, H * .5); p.vx = rnd(60, 130); p.vy = rnd(40, 90); p.r = rnd(3, 6); p.rot = rnd(0, 6.28); p.vr = rnd(-2.4, 2.4); p.col = petalCol(); p.a = rnd(.3, .6); }
    else { p.x = rnd(0, W); p.y = rnd(0, H); p.vx = rnd(-6, 6); p.vy = rnd(-9, -2); p.r = rnd(.8, 2); p.max = rnd(7, 14); p.col = lastGenre === 'darkromance' ? [255, 190, 130] : [255, 245, 220]; }
    return p;
  }
  function frame(now) {
    raf = requestAnimationFrame(frame);
    if (document.hidden || !ctx2d) return;
    var dt = Math.min(.05, (now - lastT) / 1000 || .016); lastT = now;
    var k, p, i;
    for (k in T) { var goal = k === 'dust' ? .55 : (targets[k] || 0); T[k] += (goal - T[k]) * (1 - Math.exp(-dt * 1.1)); }
    var rainK = Math.max(T.rain, (targets.storm || 0) * .9);
    var rates = { rain: RATE.rain * rainK, snow: RATE.snow * T.snow, fog: RATE.fog * T.fog, ember: RATE.ember * T.ember, fly: RATE.fly * T.fly, petal: RATE.petal * T.petal, dust: RATE.dust * T.dust };
    var counts = {}; for (i = 0; i < parts.length; i++) counts[parts[i].t] = (counts[parts[i].t] || 0) + 1;
    for (k in rates) { acc[k] = (acc[k] || 0) + rates[k] * dt; while (acc[k] >= 1) { acc[k]--; if ((counts[k] || 0) < CAP[k]) { parts.push(spawn(k)); counts[k] = (counts[k] || 0) + 1; } } }
    if ((targets.storm || 0) > .3) { if (!nextBolt) nextBolt = now + rnd(2500, 6000); if (now > nextBolt) { flash(); nextBolt = now + rnd(6000, 12000); } } else nextBolt = 0;

    ctx2d.setTransform(DPR, 0, 0, DPR, 0, 0); ctx2d.clearRect(0, 0, W, H);
    var gust = Math.sin(now * .00035) * 40 + Math.sin(now * .0011) * 14;
    var rain = [], q;
    for (i = parts.length - 1; i >= 0; i--) {
      p = parts[i]; p.life += dt;
      if (p.t === 'rain') { p.x += (p.vx + gust) * dt; p.y += p.vy * dt; if (p.y > H + 30) { parts.splice(i, 1); continue; } rain.push(p); }
      else if (p.t === 'snow') { p.x += (p.vx + gust * .6 + Math.sin(p.life * 1.3 + p.ph) * 18) * dt; p.y += p.vy * dt; if (p.y > H + 10) { parts.splice(i, 1); continue; } ctx2d.globalAlpha = p.a; ctx2d.fillStyle = '#fff'; ctx2d.beginPath(); ctx2d.arc(p.x, p.y, p.r, 0, 6.283); ctx2d.fill(); }
      else if (p.t === 'fog') { p.x += p.vx * dt; q = p.life / p.max; if (q >= 1) { parts.splice(i, 1); continue; } ctx2d.globalAlpha = p.a * Math.sin(q * Math.PI) * (.4 + T.fog); ctx2d.drawImage(fogSprite(), p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); }
      else if (p.t === 'ember') { p.x += (p.vx + Math.sin(p.life * 3 + p.ph) * 22) * dt; p.y += p.vy * dt; q = p.life / p.max; if (q >= 1 || p.y < -20) { parts.splice(i, 1); continue; } ctx2d.globalAlpha = (1 - q) * (.55 + .45 * Math.sin(p.life * 17 + p.ph)); ctx2d.drawImage(glow(p.col[0], p.col[1], p.col[2]), p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); }
      else if (p.t === 'fly') { p.x += (p.vx + Math.sin(p.life * .9 + p.ph) * 16) * dt; p.y += (p.vy + Math.cos(p.life * 1.2 + p.ph) * 14) * dt; q = p.life / p.max; if (q >= 1) { parts.splice(i, 1); continue; } ctx2d.globalAlpha = Math.sin(q * Math.PI) * (.45 + .55 * Math.sin(p.life * 2.4 + p.ph) * Math.sin(p.life * 2.4 + p.ph)); ctx2d.drawImage(glow(p.col[0], p.col[1], p.col[2]), p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); }
      else if (p.t === 'petal') { p.x += (p.vx + gust * 1.6) * dt; p.y += (p.vy + Math.sin(p.life * 2 + p.ph) * 26) * dt; p.rot += p.vr * dt; if (p.x > W + 30 || p.y > H + 30) { parts.splice(i, 1); continue; } ctx2d.globalAlpha = p.a; ctx2d.fillStyle = p.col; ctx2d.save(); ctx2d.translate(p.x, p.y); ctx2d.rotate(p.rot); ctx2d.scale(1, Math.abs(Math.cos(p.life * 2 + p.ph)) * .7 + .3); ctx2d.beginPath(); ctx2d.ellipse(0, 0, p.r * 1.5, p.r, 0, 0, 6.283); ctx2d.fill(); ctx2d.restore(); }
      else { p.x += p.vx * dt; p.y += p.vy * dt; q = p.life / p.max; if (q >= 1) { parts.splice(i, 1); continue; } ctx2d.globalAlpha = Math.sin(q * Math.PI) * .2; ctx2d.drawImage(glow(p.col[0], p.col[1], p.col[2]), p.x - p.r * 1.6, p.y - p.r * 1.6, p.r * 3.2, p.r * 3.2); }
    }
    if (rain.length) {
      ctx2d.globalAlpha = 1; ctx2d.lineWidth = 1.1; ctx2d.lineCap = 'round'; ctx2d.strokeStyle = 'rgba(205,220,255,.34)'; ctx2d.beginPath();
      for (i = 0; i < rain.length; i++) { p = rain[i]; ctx2d.moveTo(p.x, p.y); ctx2d.lineTo(p.x + (p.vx + gust) * .018 * p.l / 14, p.y - p.l); } ctx2d.stroke();
    }
    ctx2d.globalAlpha = 1;
  }
  function startLoop() { if (raf || reduce || !immersive) return; layers(); lastT = performance.now(); raf = requestAnimationFrame(frame); }
  function stopLoop() { if (raf) cancelAnimationFrame(raf); raf = 0; parts.length = 0; if (ctx2d) ctx2d.clearRect(0, 0, W, H); }

  /* ---------------------------------------------------------------- ambient soundtrack (Web Audio, no files) */
  var AC = null, M = null, L = {}, noiseBuf = null, fireT = 0, crickT = 0;
  var whiteBuf = null;
  function noiseSrc(white) {
    var s = AC.createBufferSource();
    if (white) { if (!whiteBuf) { whiteBuf = AC.createBuffer(1, AC.sampleRate * 2, AC.sampleRate); var w = whiteBuf.getChannelData(0); for (var j = 0; j < w.length; j++) w[j] = (Math.random() * 2 - 1) * .5; } s.buffer = whiteBuf; }
    else { if (!noiseBuf) { noiseBuf = AC.createBuffer(1, AC.sampleRate * 3, AC.sampleRate); var d = noiseBuf.getChannelData(0), last = 0; for (var i = 0; i < d.length; i++) { last = (last + (Math.random() * 2 - 1) * .1) / 1.02; d[i] = last * 3.2; } } s.buffer = noiseBuf; }
    s.loop = true; return s;
  }
  function chain(src, nodes, gainVal) { var g = AC.createGain(); g.gain.value = gainVal || 0; var prev = src; nodes.forEach(function (n) { prev.connect(n); prev = n; }); prev.connect(g); g.connect(M); return g; }
  function filt(type, f, q) { var n = AC.createBiquadFilter(); n.type = type; n.frequency.value = f; if (q) n.Q.value = q; return n; }
  function lfo(rate, depth, target) { var o = AC.createOscillator(), g = AC.createGain(); o.frequency.value = rate; g.gain.value = depth; o.connect(g); g.connect(target); o.start(); return o; }
  function audioBuild() {
    var s;
    s = noiseSrc(true); s.start(); L.rain = chain(s, [filt('highpass', 800), filt('lowpass', 7500)], 0);
    s = noiseSrc(); s.start(); var wf = filt('bandpass', 420, .7); L.wind = chain(s, [wf], 0); lfo(.07, 260, wf.frequency); lfo(.11, .08, L.wind.gain);
    s = noiseSrc(); s.start(); L.sea = chain(s, [filt('lowpass', 520)], 0); lfo(.09, .12, L.sea.gain);
    s = noiseSrc(); s.start(); L.fire = chain(s, [filt('lowpass', 220)], 0);
    L.night = AC.createGain(); L.night.gain.value = 0; L.night.connect(M);
    var co = AC.createOscillator(), cg = AC.createGain(); co.type = 'sine'; co.frequency.value = 4350; cg.gain.value = .5; co.connect(cg); cg.connect(L.night); co.start(); lfo(16, .5, cg.gain); lfo(.35, .5, cg.gain);
    L.drone = AC.createGain(); L.drone.gain.value = 0; var lp = filt('lowpass', 520); lp.connect(L.drone); L.drone.connect(M); L.droneLp = lp; L.droneOsc = [];
    clearInterval(fireT); fireT = setInterval(crackle, 140);
  }
  function crackle() {
    if (!AC || !L.fire || L.fire.gain.value < .02 || AC.state !== 'running') return;
    if (Math.random() > .55) return; var t = AC.currentTime, s = noiseSrc(true), f = filt('highpass', 1800 + Math.random() * 2600), g = AC.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.18 * L.fire.gain.value * 4, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + .05 + Math.random() * .06);
    s.connect(f); f.connect(g); g.connect(M); s.start(t); s.stop(t + .14);
  }
  var CHORD = { horror: [55, 58.27, 82.41], darkromance: [73.42, 110, 174.61], romance: [65.41, 98, 130.81, 164.81], fantasy: [73.42, 110, 146.83, 220], mystery: [55, 82.41, 116.54], thriller: [55, 82.41, 87.31], adventure: [65.41, 98, 130.81], scifi: [55, 110, 165], bedtime: [98, 146.83, 196], 'default': [65.41, 98, 130.81] };
  function droneFor(g) {
    if (!AC || !L.drone || L.droneFor === g) return; L.droneFor = g; var t = AC.currentTime;
    (L.droneOsc || []).forEach(function (o) { try { o.g.gain.setTargetAtTime(0, t, 1.2); o.o.stop(t + 6); } catch (e) {} });
    L.droneOsc = (CHORD[g] || CHORD['default']).map(function (f, i) {
      var o = AC.createOscillator(), gg = AC.createGain(); o.type = i % 2 ? 'triangle' : 'sine'; o.frequency.value = f; o.detune.value = (i - 1) * 4; gg.gain.value = 0; o.connect(gg); gg.connect(L.droneLp); o.start(); gg.gain.setTargetAtTime(.5 / (i + 1.4), t, 2.5); return { o: o, g: gg };
    });
  }
  function audioStart() {
    var Ctor = window.AudioContext || window.webkitAudioContext; if (!Ctor) return false;
    try {
      if (!AC) { AC = new Ctor(); M = AC.createGain(); M.gain.value = 0; var comp = AC.createDynamicsCompressor(); M.connect(comp); comp.connect(AC.destination); audioBuild(); }
      if (AC.state === 'suspended') AC.resume();
    } catch (e) { AC = null; return false; }
    return true;
  }
  var MASTER = .5;
  function setL(n, v) { if (L[n] && AC) L[n].gain.setTargetAtTime(v, AC.currentTime, 1.6); }
  function audioTargets(tg, off) {
    if (!AC || !ambient || !M) return;
    if (off || !tg) { audioFade(); return; }
    var kid = tier() === 'tiny' || tier() === 'kids', rainK = Math.max(tg.rain || 0, (tg.storm || 0) * .9);
    M.gain.setTargetAtTime(MASTER, AC.currentTime, 1.2);
    setL('rain', rainK * .42); setL('wind', .05 + (tg.petal || 0) * .22 + (tg.storm || 0) * .35 + (tg.snow || 0) * .3 + (tg.fog || 0) * .12);
    setL('sea', (tg.sea || 0) * .4); setL('fire', (tg.ember || 0) * .5);
    setL('night', rainK > .3 ? 0 : Math.max(tg.night || 0, tg.fly || 0) * .09);
    setL('drone', kid ? 0 : (.16 + (tg.beat || 0) * .12));
    if (!kid) droneFor(genre());
  }
  function audioFade() { if (!AC || !M) return; M.gain.setTargetAtTime(0, AC.currentTime, .5); }
  function thunder() {
    if (!AC || !ambient || AC.state !== 'running') return; var t = AC.currentTime, s = noiseSrc(false), f = filt('lowpass', 420), g = AC.createGain();
    f.frequency.setValueAtTime(420, t); f.frequency.exponentialRampToValueAtTime(70, t + 2.6); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.95, t + .08); g.gain.exponentialRampToValueAtTime(.0001, t + 3);
    s.connect(f); f.connect(g); g.connect(M); s.start(t); s.stop(t + 3.1);
  }
  function thump() {
    if (!AC || !ambient || AC.state !== 'running') return; var t = AC.currentTime;
    [0, .2].forEach(function (d, i) { var o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(70, t + d); o.frequency.exponentialRampToValueAtTime(42, t + d + .14); g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(i ? .6 : .9, t + d + .015); g.gain.exponentialRampToValueAtTime(.0001, t + d + .2); o.connect(g); g.connect(M); o.start(t + d); o.stop(t + d + .25); });
  }
  function thud() { if (!AC || !ambient || AC.state !== 'running') return; var t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(34, t + .4); g.gain.setValueAtTime(.9, t); g.gain.exponentialRampToValueAtTime(.0001, t + .55); o.connect(g); g.connect(M); o.start(t); o.stop(t + .6); }
  /* browsers keep sound locked until the reader touches the page; unlock it on the first touch or key */
  ['pointerdown', 'keydown', 'touchend'].forEach(function (ev) { window.addEventListener(ev, function () { if (ambient && reading && immersive) { if (audioStart()) audioTargets(targets, false); } }, { passive: true }); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { audioFade(); if (AC) setTimeout(function () { if (document.hidden && AC && AC.state === 'running') AC.suspend(); }, 900); }
    else if (reading && ambient && audioStart()) audioTargets(targets, false);
  });

  /* ---------------------------------------------------------------- story screen lifecycle */
  function ending() {
    var old = $('rd-end'); if (old) old.remove(); var art = $('story'); if (!art) return;
    var d = document.createElement('div'); d.id = 'rd-end'; d.className = 'rd-end'; d.setAttribute('aria-hidden', 'true'); d.innerHTML = '<b>The End</b><i></i>'; art.appendChild(d);
  }
  function fresh(keepScroll) {
    idx = -1; collect(); oldCount = paras.length; ending();
    if (!keepScroll) { targets = analyse('', genre()); parts.length = 0; window.scrollTo(0, 0); }
    update(true);
  }
  function enter() {
    sec = $('s-story'); bodyEl = $('story-body'); if (!sec || !bodyEl) return;
    build(); layers(); reading = true; html.classList.add('rd-reading'); html.classList.toggle('rd-on', immersive); sec.classList.add('rd-s');
    fresh(); startLoop();
    if (ambient && audioStart()) audioTargets(targets, false);
    if (get(KEY_HINT, '0') < 2 && !ambient) { put(KEY_HINT, String(+get(KEY_HINT, '0') + 1)); setTimeout(function () { say('Tap Ambient sound for rain, wind and music that follow the story.'); }, 2600); }
  }
  function leave() {
    reading = false; html.classList.remove('rd-reading'); stopLoop(); clearInterval(beatT); audioFade(); html.style.setProperty('--rd-p', '0'); idx = -1;
  }
  function watch() {
    sec = $('s-story'); bodyEl = $('story-body'); if (!sec || !bodyEl) return;
    var was = !sec.hidden; if (was) enter();
    new MutationObserver(function () { var now = !sec.hidden; if (now && !reading) enter(); else if (!now && reading) leave(); }).observe(sec, { attributes: true, attributeFilter: ['hidden'] });
    /* a new story, "Keep going" or "Another version" rebuilds the text */
    new MutationObserver(function (list) {
      if (!reading) return;
      /* only changes to the story's own children count; wrapping words inside a paragraph must not */
      var added = list.some(function (m) { return m.type === 'childList' && m.target === bodyEl; });
      if (added) { var n = bodyEl.querySelectorAll('p').length; var longer = oldCount > 0 && n > oldCount; fresh(longer); return; }
      /* read-aloud marks the paragraph being spoken: show it, bring it into view */
      var sp = bodyEl.querySelector('p.speaking'); if (sp && immersive) { reveal(sp, true); try { sp.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' }); } catch (e) {} }
    }).observe(bodyEl, { childList: true, attributes: true, attributeFilter: ['class'], subtree: true });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', watch); else watch();
  window.SSReader = { analyse: analyse, blend: blend, set: setImmersive, ambient: setAmbient, get state() { return { immersive: immersive, ambient: ambient, reading: reading, idx: idx, targets: targets }; } };
})();
