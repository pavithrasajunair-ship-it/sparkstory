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
    horror: { fog: .3, night: .5 }, darkromance: { ember: .3, night: .3 }, romance: { petal: .18, night: .15, fly: .3 },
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
    immersive = !!v; put(KEY_ON, immersive ? 'on' : 'off'); if (!immersive) shotsOff(); else if (reading) { shotsInit(); } html.classList.toggle('rd-on', immersive); if (btnI) btnI.setAttribute('aria-pressed', immersive ? 'true' : 'false');
    if (immersive) { if (reading) { idx = -1; update(true); startLoop(); if (ambient) audioTargets(targets, false); } } else { stopLoop(); clearParas(); audioFade(); }
  }
  function setAmbient(v) {
    ambient = !!v; put(KEY_AMB, ambient ? 'on' : 'off'); if (btnA) btnA.setAttribute('aria-pressed', ambient ? 'true' : 'false');
    html.classList.toggle('rd-amb', ambient && !keepOld());
    if (ambient) { if (!keepOld()) { try { window.__ss && __ss.Music.stop(); } catch (e) {} } if (audioStart()) audioTargets(targets, false); say('Ambient sound on. Turn your volume up a little.'); } else audioFade();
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
    html.style.setProperty('--rd-p', p.toFixed(3)); shotAt(p);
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
    audioTargets(targets, false); foleyFor(p.textContent);
    html.style.setProperty('--rd-pc', /romance|drama/.test(g) ? 'rgba(210,100,135,.5)' : 'rgba(150,0,20,.55)');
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
  var CAP = { rain: 150, snow: 90, fog: 7, ember: 55, fly: 34, petal: 16, dust: 26, drop: 20 };
  var RATE = { rain: 240, snow: 45, fog: .45, ember: 22, fly: 7, petal: 3, dust: 4, drop: 1.4 };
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
    else if (t === 'drop') { p.x = rnd(0, W); p.y = rnd(0, H * .85); p.r = rnd(2, 5.5); p.max = rnd(16, 34); p.sl = 0; p.ty = p.y; p.nx = rnd(2, 7); }
    else if (t === 'fly') { p.bk = /romance|drama/.test(lastGenre); p.x = rnd(0, W); p.y = rnd(H * .25, H); p.vx = rnd(-14, 14); p.vy = rnd(-12, 8); p.r = p.bk ? rnd(20, 50) : rnd(8, 18); p.max = p.bk ? rnd(12, 22) : rnd(8, 16); p.col = p.bk ? pick([[255, 196, 170], [255, 150, 175], [255, 220, 190]]) : accent(); }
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
    var winOK = !lastGenre || /romance|drama|mystery|thriller|psych|default/.test(lastGenre);
    var rates = { drop: winOK && rainK > .4 ? RATE.drop * rainK : 0, rain: RATE.rain * rainK, snow: RATE.snow * T.snow, fog: RATE.fog * T.fog, ember: RATE.ember * T.ember, fly: RATE.fly * T.fly, petal: RATE.petal * T.petal, dust: RATE.dust * T.dust };
    var counts = {}; for (i = 0; i < parts.length; i++) counts[parts[i].t] = (counts[parts[i].t] || 0) + 1;
    for (k in rates) { acc[k] = (acc[k] || 0) + rates[k] * dt; while (acc[k] >= 1) { acc[k]--; if ((counts[k] || 0) < CAP[k]) { parts.push(spawn(k)); counts[k] = (counts[k] || 0) + 1; } } }
    if ((targets.storm || 0) > .3) { if (!nextBolt) nextBolt = now + rnd(2500, 6000); if (now > nextBolt) { flash(); nextBolt = now + rnd(6000, 12000); } } else nextBolt = 0;

    ctx2d.setTransform(DPR, 0, 0, DPR, 0, 0); ctx2d.clearRect(0, 0, W, H);
    var gust = Math.sin(now * .00035) * 40 + Math.sin(now * .0011) * 14;
    var rain = [], q;
    for (i = parts.length - 1; i >= 0; i--) {
      p = parts[i]; p.life += dt;
      if (p.t === 'rain') { p.x += (p.vx + gust) * dt; p.y += p.vy * dt; if (p.y > H + 30) { parts.splice(i, 1); continue; } rain.push(p); }
      else if (p.t === 'drop') { q = p.life / p.max; if (q >= 1) { parts.splice(i, 1); continue; } p.nx -= dt; if (p.nx < 0 && !p.sl) { p.sl = rnd(.5, 1.4); p.nx = rnd(3, 8); } if (p.sl > 0) { p.sl -= dt; p.y += 46 * dt; } var a = Math.sin(q * Math.PI);
        ctx2d.globalAlpha = a * .22; ctx2d.strokeStyle = '#dfe9ff'; ctx2d.lineWidth = 1; ctx2d.beginPath(); ctx2d.arc(p.x, p.y, p.r, 0, 6.283); ctx2d.stroke(); ctx2d.globalAlpha = a * .08; ctx2d.fillStyle = '#cfe0ff'; ctx2d.fill(); ctx2d.globalAlpha = a * .5; ctx2d.fillStyle = '#fff'; ctx2d.beginPath(); ctx2d.arc(p.x - p.r * .3, p.y - p.r * .35, p.r * .22, 0, 6.283); ctx2d.fill();
        if (p.y - p.ty > 6) { ctx2d.globalAlpha = a * .07; ctx2d.strokeStyle = '#dfe9ff'; ctx2d.beginPath(); ctx2d.moveTo(p.x, p.ty); ctx2d.lineTo(p.x, p.y - p.r); ctx2d.stroke(); } }
      else if (p.t === 'snow') { p.x += (p.vx + gust * .6 + Math.sin(p.life * 1.3 + p.ph) * 18) * dt; p.y += p.vy * dt; if (p.y > H + 10) { parts.splice(i, 1); continue; } ctx2d.globalAlpha = p.a; ctx2d.fillStyle = '#fff'; ctx2d.beginPath(); ctx2d.arc(p.x, p.y, p.r, 0, 6.283); ctx2d.fill(); }
      else if (p.t === 'fog') { p.x += p.vx * dt; q = p.life / p.max; if (q >= 1) { parts.splice(i, 1); continue; } ctx2d.globalAlpha = p.a * Math.sin(q * Math.PI) * (.4 + T.fog); ctx2d.drawImage(fogSprite(), p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); }
      else if (p.t === 'ember') { p.x += (p.vx + Math.sin(p.life * 3 + p.ph) * 22) * dt; p.y += p.vy * dt; q = p.life / p.max; if (q >= 1 || p.y < -20) { parts.splice(i, 1); continue; } ctx2d.globalAlpha = (1 - q) * (.55 + .45 * Math.sin(p.life * 17 + p.ph)); ctx2d.drawImage(glow(p.col[0], p.col[1], p.col[2]), p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); }
      else if (p.t === 'fly') { p.x += (p.vx + Math.sin(p.life * .9 + p.ph) * 16) * dt; p.y += (p.vy + Math.cos(p.life * 1.2 + p.ph) * 14) * dt; q = p.life / p.max; if (q >= 1) { parts.splice(i, 1); continue; } ctx2d.globalAlpha = Math.sin(q * Math.PI) * (.45 + .55 * Math.sin(p.life * 2.4 + p.ph) * Math.sin(p.life * 2.4 + p.ph)) * (p.bk ? .5 : 1); ctx2d.drawImage(glow(p.col[0], p.col[1], p.col[2]), p.x - p.r, p.y - p.r, p.r * 2, p.r * 2); }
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
    setL('drone', (kid || musicOn() || keepOld()) ? 0 : (SCORE_FOR[genre()] && ['horror', 'mystery', 'thriller'].indexOf(SCORE_FOR[genre()]) < 0 ? .06 : .16) + (tg.beat || 0) * .1);
    if (!kid && !musicOn() && !keepOld()) droneFor(genre());
    scoreStart();
  }
  function audioFade() { scoreStop(); if (!AC || !M) return; M.gain.setTargetAtTime(0, AC.currentTime, .5); }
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

  /* ---------------------------------------------------------------- the score: music that fits the kind of story */
  var BUS = null, SC = { timer: 0, next: 0, n: 0, key: '' };
  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function rb() { return Math.random(); }
  function bus() {
    if (BUS || !AC) return BUS;
    var inp = AC.createGain(), dry = AC.createGain(), wet = AC.createGain(); dry.gain.value = .85; wet.gain.value = .5; inp.connect(dry); dry.connect(M);
    [[.037, .44, 3000], [.061, .4, 2500], [.097, .36, 2100], [.151, .32, 1700], [.233, .28, 1400]].forEach(function (d) {
      var dl = AC.createDelay(1), fb = AC.createGain(), lp = filt('lowpass', d[2]); dl.delayTime.value = d[0]; fb.gain.value = d[1]; inp.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet);
    });
    wet.connect(M); BUS = inp; return BUS;
  }
  var PIANO = [[1, 'sine', 1], [2, 'triangle', .3], [3, 'sine', .1], [4, 'sine', .05]], BOX = [[1, 'sine', 1], [4, 'sine', .35], [6.3, 'sine', .12]], HARP = [[1, 'triangle', 1], [2, 'sine', .4], [3, 'sine', .15]], BELL = [[1, 'sine', 1], [2.76, 'sine', .45], [5.4, 'sine', .2], [8.9, 'sine', .08]];
  function note(f, t, vel, o) {
    o = o || {}; var dur = o.dur || 2.4, g = AC.createGain(), lp = filt('lowpass', 5200);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel * (o.gain || .2), t + (o.atk || .006)); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    lp.frequency.setValueAtTime(o.lp || 5200, t); lp.frequency.exponentialRampToValueAtTime(900, t + dur * .7);
    (o.parts || PIANO).forEach(function (q) { var os = AC.createOscillator(), pg = AC.createGain(); os.type = q[1]; os.frequency.value = f * q[0]; os.detune.value = (rb() - .5) * 7; pg.gain.value = q[2]; os.connect(pg); pg.connect(g); os.start(t); os.stop(t + dur + .1); });
    g.connect(lp); lp.connect(bus());
  }
  function pad(ms, t, dur, gain, cut) {
    ms.forEach(function (m, i) {
      [-7, 6].forEach(function (d) {
        var os = AC.createOscillator(), g = AC.createGain(), lp = filt('lowpass', cut || 700); os.type = 'sawtooth'; os.frequency.value = mtof(m); os.detune.value = d + i;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime((gain || .05) / ms.length, t + dur * .42); g.gain.linearRampToValueAtTime(0, t + dur); os.connect(lp); lp.connect(g); g.connect(bus()); os.start(t); os.stop(t + dur + .1);
      });
    });
  }
  function click(t, v) { var s = noiseSrc(true), f = filt('highpass', 4200), g = AC.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .03); s.connect(f); f.connect(g); g.connect(M); s.start(t); s.stop(t + .05); }
  function drum(t, v) { var o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(42, t + .22); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + .45); o.connect(g); g.connect(bus()); o.start(t); o.stop(t + .5); }
  function pick(a) { return a[Math.floor(rb() * a.length)]; }
  var CH = {
    romance: [[48, 55, 59, 64, 67], [45, 52, 55, 60, 64], [41, 48, 52, 57, 60], [43, 50, 55, 59, 64]],
    dark: [[38, 45, 50, 53, 57], [34, 41, 46, 50, 53], [43, 50, 55, 58, 62], [45, 52, 55, 61, 64]]
  };
  var PENT = { major: [72, 74, 76, 79, 81, 84], dark: [62, 65, 69, 70, 74, 77], lyd: [62, 64, 66, 69, 71, 74, 76, 78, 81, 83, 86], kal: [62, 64, 67, 69, 71, 74] };
  var walk = 3;
  var PATT = {
    romance: { bpm: 56, sub: 2, step: function (t, n, spb, L) {
      var i = n % 8, ch = CH.romance[Math.floor(n / 8) % 4], ap = [1, 2, 3, 4, 3, 2, 4, 3];
      if (i === 0) { note(mtof(ch[0]), t, .85, { dur: 5, gain: .26 }); pad(ch.slice(1, 4), t, 7.5, .07 + .05 * L, 800); }
      if (i !== 7 || rb() < .5) note(mtof(ch[ap[i]] + (i > 3 ? 12 : 0)), t + (rb() - .5) * .02, .4 + .35 * L * rb() + .15, { dur: 3 });
      if (i === 4 && rb() < .55) note(mtof(pick(PENT.major)), t, .5, { dur: 3.4, parts: BOX, gain: .16 });
    } },
    dark: { bpm: 46, sub: 2, step: function (t, n, spb, L) {
      var i = n % 8, ch = CH.dark[Math.floor(n / 8) % 4];
      if (i === 0) { note(mtof(ch[0]), t, .9, { dur: 6, gain: .3 }); pad(ch.slice(0, 3), t, 9, .09 + .05 * L, 420); }
      if (i % 2 === 0 && rb() < .8) note(mtof(ch[1 + (i / 2) % 4]), t, .35 + .3 * L, { dur: 3.4 });
      if (i === 5 && rb() < .5) note(mtof(pick(PENT.dark) + 12), t, .45, { dur: 4, parts: BOX, gain: .14 });
    } },
    fantasy: { bpm: 64, sub: 2, step: function (t, n, spb, L) {
      if (n % 32 === 0) pad([38, 45, 52, 57], t, 14, .08, 900);
      if (rb() < .42 + .2 * L) { walk = Math.max(0, Math.min(PENT.lyd.length - 1, walk + pick([-2, -1, 1, 2]))); note(mtof(PENT.lyd[walk]), t, .45 + .3 * rb(), { dur: 3, parts: HARP, gain: .17 }); }
      if (n % 16 === 8 && rb() < .6) for (var k = 0; k < 5; k++) note(mtof(PENT.lyd[k * 2]), t + k * .08, .3 + k * .05, { dur: 3.2, parts: HARP, gain: .14 });
      if (rb() < .07) note(mtof(pick([88, 91, 93, 95])), t, .3, { dur: 5, parts: BELL, gain: .09 });
    } },
    mystery: { bpm: 52, sub: 1, step: function (t, n, spb, L) {
      if (n % 12 === 0) pad([33, 40, 46], t, 12, .06, 380);
      if (rb() < .45) note(mtof(pick([33, 40, 45, 36])), t, .7, { dur: 5, gain: .27 });
      if (rb() < .12 + .1 * L) note(mtof(pick([81, 84, 88, 78])), t, .3, { dur: 4.5, parts: BELL, gain: .08 });
      click(t, .07);
    } },
    thriller: { bpm: 84, sub: 1, step: function (t, n, spb, L) {
      note(mtof(28), t, .55 + .4 * L, { dur: .6, gain: .32, parts: [[1, 'sine', 1], [2, 'sine', .2]] }); if (n % 2) click(t + spb / 2, .05 + .06 * L);
      if (n % 16 === 0) pad([33, 40, 45], t, 16, .06, 360); if (n % 4 === 3 && rb() < .5) note(mtof(pick([57, 58, 60])), t, .25, { dur: 2, gain: .1 });
    } },
    horror: { bpm: 40, sub: 1, step: function (t) {
      var r = rb();
      if (r < .1) note(mtof(pick([52, 55, 58])), t, .4, { dur: 7, parts: BELL, gain: .1 });
      else if (r < .18) { var o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(1900, t); o.frequency.exponentialRampToValueAtTime(1250, t + 4); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.025, t + 2); g.gain.linearRampToValueAtTime(0, t + 4.2); o.connect(g); g.connect(bus()); o.start(t); o.stop(t + 4.3); }
      else if (r < .25) FOL.creak(t); else if (r < .31) drum(t, .35);
    } },
    adventure: { bpm: 76, sub: 2, step: function (t, n, spb, L) {
      if (n % 16 === 0) pad([38, 45, 50, 57], t, 12, .07, 900); if (rb() < .52) note(mtof(pick(PENT.kal) + (rb() < .3 ? 12 : 0)), t, .4 + .3 * rb(), { dur: 1.6, parts: [[1, 'triangle', 1], [3, 'sine', .15]], gain: .16 });
      if (n % 8 === 0) drum(t, .22 + .3 * L);
    } },
    scifi: { bpm: 92, sub: 4, step: function (t, n, spb, L) {
      var sc = [50, 53, 57, 60, 62, 65]; if (n % 64 === 0) pad([38, 45, 53], t, 14, .06, 600);
      if (rb() < .7) note(mtof(sc[(n * 3 + Math.floor(n / 16)) % sc.length] + (n % 8 < 4 ? 12 : 0)), t, .22 + .15 * L, { dur: .5, gain: .1, parts: [[1, 'sawtooth', .6], [2, 'square', .2]], lp: 2600 });
    } },
    hero: { bpm: 96, sub: 2, step: function (t, n, spb, L) {
      var ch = [[43, 50, 55, 59], [41, 48, 53, 57], [36, 43, 48, 52], [38, 45, 50, 54]][Math.floor(n / 16) % 4], i = n % 16;
      if (i === 0) { note(mtof(ch[0]), t, .9, { dur: 4, gain: .3 }); pad(ch, t, 8, .08 + .05 * L, 1100); }
      if (i % 4 === 0) drum(t, .2 + .3 * L); if (i % 8 === 4) click(t, .09);
      if ([0, 3, 6, 8, 11, 14].indexOf(i) >= 0 && rb() < .85) note(mtof(ch[(i / 3 | 0) % 4] + 24), t, .35 + .3 * L, { dur: 1.2, parts: [[1, 'triangle', 1], [2, 'sine', .3]], gain: .14 });
    } },
    dystopia: { bpm: 60, sub: 2, step: function (t, n, spb, L) {
      if (n % 32 === 0) pad([31, 38, 43, 46], t, 16, .08, 320);
      if (n % 8 === 0) { var o = AC.createOscillator(), g = AC.createGain(); o.type = 'sine'; o.frequency.value = 55; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.14 + .08 * L, t + .06); g.gain.exponentialRampToValueAtTime(.0001, t + 1.4); o.connect(g); g.connect(bus()); o.start(t); o.stop(t + 1.5); }
      if (n % 4 === 2) click(t, .05 + .05 * L); if (rb() < .09) note(mtof(pick([69, 72, 75, 77])), t, .3, { dur: 4, parts: BELL, gain: .07 });
    } },
    humor: { bpm: 108, sub: 2, step: function (t, n, spb, L) {
      var sc = [60, 62, 64, 67, 69, 72], i = n % 8, ch = [48, 48, 53, 55][Math.floor(n / 8) % 4];
      if (i % 4 === 0) note(mtof(ch), t, .7, { dur: .45, gain: .22, parts: [[1, 'triangle', 1]] });
      if (i % 2 === 1 || rb() < .3) note(mtof(sc[Math.floor(rb() * sc.length)] + (rb() < .3 ? 12 : 0)), t, .4 + .2 * rb(), { dur: .35, gain: .13, parts: [[1, 'triangle', 1], [2, 'sine', .25]] });
      if (n % 16 === 15 && rb() < .5) note(mtof(84), t, .4, { dur: 1.2, parts: BELL, gain: .08 });
    } },
    friends: { bpm: 72, sub: 2, step: function (t, n, spb, L) {
      var ch = [[48, 55, 60, 64], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59]][Math.floor(n / 8) % 4], i = n % 8, pat = [0, 2, 1, 3, 2, 1, 3, 2];
      note(mtof(ch[pat[i]] + (i > 3 ? 12 : 0)), t + (rb() - .5) * .015, .45 + .25 * L, { dur: 1.9, gain: .2, parts: [[1, 'triangle', 1], [2, 'sine', .35], [3, 'sine', .1]] });
      if (i === 0) pad(ch.slice(0, 3), t, 6, .05, 700); if (i === 6 && rb() < .4) note(mtof(pick(PENT.major)), t, .35, { dur: 2.4, parts: HARP, gain: .12 });
    } },
    historical: { bpm: 66, sub: 2, step: function (t, n, spb, L) {
      var ch = [[50, 57, 62, 65], [46, 53, 58, 62], [43, 50, 55, 58], [45, 52, 57, 61]][Math.floor(n / 16) % 4], i = n % 16;
      if (i === 0) { note(mtof(ch[0] - 12), t, .8, { dur: 5, gain: .26 }); pad(ch.slice(1), t, 9, .07, 650); }
      if (i % 2 === 0) note(mtof(ch[[1, 2, 3, 2, 1, 3, 2, 3][(i / 2) % 8] ] + 12), t, .35 + .25 * L, { dur: 1.4, gain: .15, parts: [[1, 'sawtooth', .35], [2, 'triangle', .4], [3, 'sine', .15]], lp: 2400 });
    } },
    spooky: { bpm: 50, sub: 2, step: function (t, n, spb, L) {
      var i = n % 12, sc = [62, 65, 68, 69, 72, 74];
      if (n % 32 === 0) pad([38, 45, 50], t, 14, .06, 480);
      if (i % 3 === 0 && rb() < .75) note(mtof(sc[(n / 3 | 0) % sc.length] + 12), t, .35 + .2 * L, { dur: 2.6, parts: BOX, gain: .17 });
      if (rb() < .05) FOL.creak(t); if (rb() < .06) note(mtof(pick([81, 84, 87])), t, .25, { dur: 4, parts: BELL, gain: .07 });
    } },
    animals: { bpm: 68, sub: 2, step: function (t, n, spb, L) {
      if (n % 32 === 0) pad([43, 50, 55], t, 14, .05, 750);
      if (rb() < .5) { walk = Math.max(0, Math.min(5, walk + pick([-1, 1, 1, -2, 2]))); note(mtof(PENT.major[walk]), t, .4 + .2 * rb(), { dur: 1.8, gain: .14, parts: [[1, 'sine', 1], [2, 'sine', .12], [3, 'triangle', .05]] }); }
      if (n % 16 === 6 && rb() < .5) note(mtof(pick([86, 88, 91, 93])), t, .2, { dur: .5, gain: .06, parts: [[1, 'sine', 1]] });
    } },
    bedtime: { bpm: 54, sub: 2, step: function (t, n) {
      if (n % 32 === 0) pad([48, 55, 60], t, 14, .05, 700); if (rb() < .5) { walk = Math.max(0, Math.min(5, walk + pick([-1, 1, 1, -2, 2]))); note(mtof(PENT.major[walk] - 12), t, .5, { dur: 2.6, parts: BOX, gain: .2 }); }
    } }
  };
  var SCORE_FOR = { romance: 'romance', romance2: 'romance', drama: 'romance', darkromance: 'dark', fantasy: 'fantasy', mystery: 'mystery', psych: 'mystery', thriller: 'thriller', horror: 'horror', adventure: 'adventure', humor: 'humor', comedy: 'humor', scifi: 'scifi', bedtime: 'bedtime', hero: 'hero', superhero: 'hero', dystopian: 'dystopia', friends: 'friends', friendship: 'friends', historical: 'historical', spooky: 'spooky', animals: 'animals' };
  /* real recorded-sound music: one looping track per kind of story (music/*.mp3), with the synth score as a fallback */
  var TRK = { romance: 'romance', romance2: 'romance', darkromance: 'darkromance', drama: 'drama', fantasy: 'fantasy', mystery: 'mystery', psych: 'mystery', thriller: 'thriller', horror: 'horror', adventure: 'adventure', scifi: 'scifi', bedtime: 'bedtime', hero: 'hero', superhero: 'hero', dystopian: 'dystopia', humor: 'humor', comedy: 'humor', friends: 'friends', friendship: 'friends', historical: 'historical', spooky: 'spooky', animals: 'animals' };
  var MUS = { el: null, key: '', failed: {} };
  var tileGenre = ''; /* the tile the reader picked: more exact than the backdrop (Spooky shares the horror backdrop) */
  document.addEventListener('click', function (e) { var t = e.target && e.target.closest && e.target.closest('[data-genre]'); if (t) tileGenre = t.getAttribute('data-genre') || ''; var a = e.target && e.target.closest && e.target.closest('#age-grid [data-tier]'); if (a && !t) tileGenre = ''; }, true);
  function keepOld() { var g = TRK[tileGenre] ? tileGenre : genre(); return g === 'romance' || g === 'romance2' || g === 'darkromance'; } /* these three keep the original Music button tunes */
  function trackFor() { return tier() === 'tiny' ? 'bedtime' : (TRK[tileGenre] || TRK[genre()] || 'bedtime'); }
  function musicOn() { return !!window.Audio && !keepOld() && !MUS.failed[trackFor()]; }
  function mfade(el, to, ms, done) {
    clearInterval(el._f); var from = el.volume, t0 = Date.now();
    el._f = setInterval(function () { var p = Math.min(1, (Date.now() - t0) / ms); try { el.volume = Math.max(0, Math.min(1, from + (to - from) * p)); } catch (e) {} if (p >= 1) { clearInterval(el._f); if (done) done(); } }, 60);
  }
  function musicStart(k) {
    var vol = tier() === 'kids' ? .42 : .5;
    if (MUS.el && MUS.key === k) { if (MUS.el.paused) { var q = MUS.el.play(); if (q && q.catch) q.catch(function () {}); mfade(MUS.el, vol, 1800); } return; }
    var old = MUS.el; if (old) mfade(old, 0, 1800, function () { old.pause(); });
    var a = new Audio('music/' + k + '.mp3'); a.loop = true; a.volume = 0; a.preload = 'auto';
    a.onerror = function () { MUS.failed[k] = 1; if (MUS.el === a) { MUS.el = null; MUS.key = ''; if (ambient) { audioTargets(targets, false); } } };
    MUS.el = a; MUS.key = k; var pr = a.play(); if (pr && pr.catch) pr.catch(function () {}); mfade(a, vol, 2600);
  }
  function musicOut() { var el = MUS.el; if (!el) return; mfade(el, 0, 700, function () { el.pause(); }); }
  function scoreKey() { var t = tier(); if (t === 'tiny') return 'bedtime'; return SCORE_FOR[genre()] || 'bedtime'; }
  function intensity() { var m = Math.max(targets.beat || 0, targets.storm || 0, targets.shake || 0); var pr = parseFloat(html.style.getPropertyValue('--rd-p')) || 0; return Math.min(1, .25 + .4 * pr + .35 * m); }
  function scoreTick() {
    if (!AC || AC.state !== 'running' || !ambient || !M) return; var P = PATT[SC.key] || PATT.bedtime, spb = 60 / P.bpm, L = intensity();
    while (SC.next < AC.currentTime + .9) { try { P.step(SC.next, SC.n, spb, L); } catch (e) {} SC.next += spb / P.sub; SC.n++; }
  }
  function scoreStart() {
    if (!AC || !ambient) return;
    if (keepOld()) { scoreHalt(); musicOut(); return; }
    if (musicOn()) { scoreHalt(); musicStart(trackFor()); return; }
    var k = scoreKey(); if (SC.timer && SC.key === k) return; musicOut(); scoreHalt();
    SC.key = k; SC.n = 0; SC.next = AC.currentTime + .5; walk = 3; SC.timer = setInterval(scoreTick, 200);
  }
  function scoreHalt() { clearInterval(SC.timer); SC.timer = 0; SC.key = ''; }
  function scoreStop() { scoreHalt(); musicOut(); }

  /* ---------------------------------------------------------------- foley: the small sounds the words ask for */
  var FOL = {
    clink: function (t) { [2400, 3150].forEach(function (f, i) { note(f, t + i * .06, .5, { dur: 1.6, parts: BELL, gain: .09 }); }); },
    creak: function (t) { var o = AC.createOscillator(), f = filt('bandpass', 520, 5), g = AC.createGain(), v = AC.createOscillator(), vg = AC.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(78, t); o.frequency.linearRampToValueAtTime(132, t + 1.3); v.frequency.value = 9; vg.gain.value = 9; v.connect(vg); vg.connect(o.frequency); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.07, t + .2); g.gain.linearRampToValueAtTime(0, t + 1.4); o.connect(f); f.connect(g); g.connect(bus()); o.start(t); v.start(t); o.stop(t + 1.5); v.stop(t + 1.5); },
    knock: function (t) { [0, .22, .46].forEach(function (d) { var o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(170, t + d); o.frequency.exponentialRampToValueAtTime(80, t + d + .08); g.gain.setValueAtTime(.5, t + d); g.gain.exponentialRampToValueAtTime(.0001, t + d + .16); o.connect(g); g.connect(bus()); o.start(t + d); o.stop(t + d + .2); click(t + d, .08); }); },
    steps: function (t) { for (var i = 0; i < 6; i++) { var s = noiseSrc(false), f = filt('lowpass', 420 + (i % 2) * 90), g = AC.createGain(), tt = t + i * .52; g.gain.setValueAtTime(.0001, tt); g.gain.linearRampToValueAtTime(.35, tt + .015); g.gain.exponentialRampToValueAtTime(.0001, tt + .16); s.connect(f); f.connect(g); g.connect(M); s.start(tt); s.stop(tt + .2); } },
    tick: function (t) { for (var i = 0; i < 6; i++) click(t + i * .5, .12); },
    bell: function (t) { note(392, t, .8, { dur: 7, parts: BELL, gain: .16 }); },
    owl: function (t) { [0, .7].forEach(function (d) { var o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(350, t + d); o.frequency.linearRampToValueAtTime(300, t + d + .45); g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.12, t + d + .08); g.gain.linearRampToValueAtTime(0, t + d + .5); o.connect(g); g.connect(bus()); o.start(t + d); o.stop(t + d + .55); }); },
    howl: function (t) { var o = AC.createOscillator(), f = filt('bandpass', 850, 3), g = AC.createGain(), v = AC.createOscillator(), vg = AC.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(260, t); o.frequency.linearRampToValueAtTime(470, t + 1.1); o.frequency.linearRampToValueAtTime(330, t + 2.8); v.frequency.value = 5.5; vg.gain.value = 8; v.connect(vg); vg.connect(o.frequency); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.06, t + .6); g.gain.linearRampToValueAtTime(0, t + 3); o.connect(f); f.connect(g); g.connect(bus()); o.start(t); v.start(t); o.stop(t + 3.1); v.stop(t + 3.1); },
    whisper: function (t) { [0, .3, .62].forEach(function (d) { var s = noiseSrc(true), f = filt('bandpass', 3600, .9), g = AC.createGain(); g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.11, t + d + .08); g.gain.linearRampToValueAtTime(0, t + d + .26); s.connect(f); f.connect(g); g.connect(bus()); s.start(t + d); s.stop(t + d + .3); }); },
    sigh: function (t) { var s = noiseSrc(true), f = filt('lowpass', 1500), g = AC.createGain(); f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(380, t + 1.4); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.1, t + .35); g.gain.linearRampToValueAtTime(0, t + 1.5); s.connect(f); f.connect(g); g.connect(bus()); s.start(t); s.stop(t + 1.6); },
    gasp: function (t) { var s = noiseSrc(true), f = filt('bandpass', 1500, .8), g = AC.createGain(); f.frequency.setValueAtTime(1500, t); f.frequency.exponentialRampToValueAtTime(3300, t + .3); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .12); g.gain.linearRampToValueAtTime(0, t + .34); s.connect(f); f.connect(g); g.connect(M); s.start(t); s.stop(t + .4); },
    sting: function (t) { [0, 1].forEach(function (k) { var o = AC.createOscillator(), lp = filt('lowpass', 2600), g = AC.createGain(), v = AC.createOscillator(), vg = AC.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(k ? 698 : 659, t); o.frequency.linearRampToValueAtTime(k ? 712 : 673, t + 1.5); v.frequency.value = 6; vg.gain.value = 6; v.connect(vg); vg.connect(o.frequency); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.045, t + .12); g.gain.linearRampToValueAtTime(0, t + 1.7); o.connect(lp); lp.connect(g); g.connect(bus()); o.start(t); v.start(t); o.stop(t + 1.8); v.stop(t + 1.8); }); },
    match: function (t) { var s = noiseSrc(true), f = filt('highpass', 3200), g = AC.createGain(); g.gain.setValueAtTime(.25, t); g.gain.exponentialRampToValueAtTime(.0001, t + .18); s.connect(f); f.connect(g); g.connect(M); s.start(t); s.stop(t + .2); var s2 = noiseSrc(true), f2 = filt('bandpass', 700, .7), g2 = AC.createGain(); f2.frequency.setValueAtTime(500, t + .1); f2.frequency.exponentialRampToValueAtTime(1800, t + .5); g2.gain.setValueAtTime(0, t + .1); g2.gain.linearRampToValueAtTime(.1, t + .22); g2.gain.linearRampToValueAtTime(0, t + .6); s2.connect(f2); f2.connect(g2); g2.connect(M); s2.start(t + .1); s2.stop(t + .7); },
    chimes: function (t) { for (var i = 0; i < 6; i++) note(1200 + rb() * 1600, t + i * (.1 + rb() * .12), .4, { dur: 3, parts: BELL, gain: .07 }); },
    page: function (t) { [0, .35].forEach(function (d) { var s = noiseSrc(true), f = filt('highpass', 2200), g = AC.createGain(); g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.09, t + d + .05); g.gain.linearRampToValueAtTime(0, t + d + .22); s.connect(f); f.connect(g); g.connect(M); s.start(t + d); s.stop(t + d + .25); }); },
    phone: function (t) { [0, .35].forEach(function (d) { var o = AC.createOscillator(), g = AC.createGain(); o.type = 'square'; o.frequency.value = 190; g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(.035, t + d + .01); g.gain.setValueAtTime(.035, t + d + .22); g.gain.linearRampToValueAtTime(0, t + d + .25); o.connect(g); g.connect(M); o.start(t + d); o.stop(t + d + .3); }); },
    kiss: function (t) { note(1047, t + .2, .5, { dur: 2.4, parts: BOX, gain: .09 }); note(1319, t + .45, .5, { dur: 2.8, parts: BOX, gain: .09 }); FOL.sigh(t + .1); var ch = CH.romance[0]; pad(ch.slice(0, 4), t, 6, .09, 1100); },
    sad: function (t) { [69, 67, 64].forEach(function (m, i) { note(mtof(m), t + i * .9, .55, { dur: 4, gain: .22 }); }); pad([45, 52, 57], t, 7, .07, 520); },
    joy: function (t) { [60, 64, 67, 72, 76].forEach(function (m, i) { note(mtof(m + 12), t + i * .12, .5, { dur: 2.6, parts: HARP, gain: .14 }); }); },
    heartbeat: function (t) { thumpAt(t); }
  };
  function thumpAt(t) { [0, .2].forEach(function (d, i) { var o = AC.createOscillator(), g = AC.createGain(); o.frequency.setValueAtTime(70, t + d); o.frequency.exponentialRampToValueAtTime(42, t + d + .14); g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(i ? .5 : .75, t + d + .015); g.gain.exponentialRampToValueAtTime(.0001, t + d + .2); o.connect(g); g.connect(M); o.start(t + d); o.stop(t + d + .25); }); }
  var FOLEY = [
    [/\b(kiss\w*|embrac\w*|hugg\w*|held (?:her|his|my) hand|fell in love|in love|love you|lips)\b/i, 'kiss'],
    [/\b(cry\w*|cried|tears?|sobb\w*|goodbye|funeral|grief|mourn\w*|alone|lost (?:her|him|them)|never see)\b/i, 'sad'],
    [/\b(laugh\w*|giggl\w*|delight\w*|dancing|danced|celebrat\w*|cheer\w*|happiest|grinned)\b/i, 'joy'],
    [/\b(whisper\w*|murmur\w*|hushed|breathed (?:into|against))\b/i, 'whisper'],
    [/\b(sigh\w*|exhal\w*|let out a breath)\b/i, 'sigh'],
    [/\b(wine|champagne|glasses?|toast|cheers|clinked|cups?)\b/i, 'clink'],
    [/\b(knock\w*|tapped on)\b/i, 'knock'],
    [/\b(door (?:creak\w*|opened|swung)|creak\w*|hinge\w*|attic|floorboards?)\b/i, 'creak'],
    [/\b(footsteps?|footfalls?|walked|stalked|crept|tiptoe\w*|stairs)\b/i, 'steps'],
    [/\b(clock|ticking|tick|midnight|deadline|countdown)\b/i, 'tick'],
    [/\b(church bell|bells?|chim\w+|tolled)\b/i, 'bell'],
    [/\b(owl|hooted)\b/i, 'owl'], [/\b(wolf|wolves|howl\w*)\b/i, 'howl'],
    [/\b(wind chimes?|chimes)\b/i, 'chimes'],
    [/\b(gasp\w*|startl\w*|froze|flinch\w*|jolt\w*)\b/i, 'gasp'],
    [/\b(suddenly|shadow\w*|stranger|vanish\w*|figure in|watching (?:her|him|them))\b/i, 'sting'],
    [/\b(match(?:es)?|lit (?:a|the) (?:candle|cigarette|lantern|fire)|struck a)\b/i, 'match'],
    [/\b(page|pages|letter|diary|journal|book|notebook)\b/i, 'page'],
    [/\b(phone (?:rang|buzzed|lit)|buzzed|notification|text message|ringing)\b/i, 'phone']
  ];
  var lastFoley = {}, foleyN = 0;
  function foleyFor(text) {
    if (!AC || !ambient || AC.state !== 'running') return; foleyN++; var t0 = AC.currentTime + .6, played = 0;
    for (var i = 0; i < FOLEY.length && played < 2; i++) {
      if (!FOLEY[i][0].test(text)) continue; var name = FOLEY[i][1]; if (foleyN - (lastFoley[name] || -9) < 4) continue;
      lastFoley[name] = foleyN; try { FOL[name](t0 + played * 1.4); } catch (e) {} played++;
    }
  }

  /* ---------------------------------------------------------------- pictures: the backdrop changes shot as the story moves */
  var IMGS = {
    romance: ['genres/rom-hands', 'genres/rom-forehead', 'genres/rom-dance', 'genres/rom-window', 'genres/rom-city', 'genres/rom-rain', 'scenes/romance'], romance2: ['genres/rom-city', 'genres/rom-window', 'genres/rom-rain', 'genres/rom-dance', 'genres/rom-forehead', 'genres/rom-hands'], drama: ['genres/drama', 'scenes/romance', 'covers/romance-2'],
    darkromance: ['genres/dark-couple', 'genres/dark-wine', 'genres/dark-masks', 'genres/dark-rose', 'genres/dark-velvet', 'scenes/darkromance'], fantasy: ['scenes/fantasy', 'covers/fantasy-1', 'covers/fantasy-2'],
    horror: ['scenes/horror', 'covers/horror-1'], mystery: ['scenes/mystery', 'covers/mystery-1'], psych: ['genres/psych', 'scenes/mystery', 'covers/mystery-1'], thriller: ['genres/thriller', 'scenes/thriller', 'scenes/mystery'],
    adventure: ['scenes/adventure', 'genres/adventure', 'covers/adventure-1'], superhero: ['genres/superhero', 'genres/thriller'], scifi: ['genres/scifi', 'genres/dystopian'], dystopian: ['genres/dystopian', 'genres/thriller'], humor: ['genres/comedy', 'scenes/adventure'], spooky: ['genres/spooky', 'scenes/horror'], historical: ['genres/historical', 'scenes/mystery']
  };
  var shotsEl, shotEls = [], seq = [], seqKey = '', shotIdx = -1, shotFlip = 0;
  function shotsInit() {
    root = $('ss-scene'); if (!root) return;
    if (!shotsEl) { shotsEl = document.createElement('div'); shotsEl.id = 'rd-shots'; shotsEl.setAttribute('aria-hidden', 'true'); for (var i = 0; i < 2; i++) { var d = document.createElement('div'); d.className = 'rd-shot'; shotsEl.appendChild(d); shotEls.push(d); } var f = $('rd-fx'); root.insertBefore(shotsEl, $('rd-tint') || f || null); }
    var g = genre(), list = IMGS[g]; if (tier() === 'tiny') list = null;
    var key = g + (window.innerWidth < 700 ? 'm' : 'd'); if (key === seqKey) return; seqKey = key; shotIdx = -1; seq = [];
    if (!list) { shotsEl.classList.remove('on'); return; }
    var mob = window.innerWidth < 700, files = list.map(function (b) { return b.indexOf('scenes/') === 0 ? b + (mob ? '-m' : '') + '.webp' : b + '.webp'; });
    for (var v = 0; v < 2; v++) files.forEach(function (u, i) { seq.push({ u: u, c: (i + v * 2) % 4, soft: u.indexOf('covers/') === 0 }); });
    files.forEach(function (u) { var im = new Image(); im.src = u; });
  }
  function shotAt(pr) {
    if (!shotsEl || !seq.length || !immersive) return; var k = Math.min(seq.length - 1, Math.floor(pr * seq.length));
    if (k === shotIdx) return; shotIdx = k; var s = seq[k], on = shotEls[shotFlip % 2], off = shotEls[(shotFlip + 1) % 2]; shotFlip++;
    on.style.backgroundImage = 'url(' + s.u + ')'; on.className = 'rd-shot c' + s.c + (s.soft ? ' soft' : '') + ' in'; off.classList.remove('in'); shotsEl.classList.add('on');
  }
  function shotsOff() { if (shotsEl) shotsEl.classList.remove('on'); shotIdx = -1; seqKey = ''; }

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
    build(); layers(); shotsInit(); reading = true; html.classList.add('rd-reading'); html.classList.toggle('rd-on', immersive); sec.classList.add('rd-s');
    fresh(); startLoop();
    if (ambient && audioStart()) audioTargets(targets, false);
    if (get(KEY_HINT, '0') < 2 && !ambient) { put(KEY_HINT, String(+get(KEY_HINT, '0') + 1)); setTimeout(function () { say('Tap Ambient sound for rain, wind and music that follow the story.'); }, 2600); }
  }
  function leave() {
    reading = false; html.classList.remove('rd-reading'); shotsOff(); stopLoop(); clearInterval(beatT); audioFade(); html.style.setProperty('--rd-p', '0'); idx = -1;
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
  window.SSReader = { _t: function () { return { MUS: MUS, PATT: PATT, FOL: FOL, FOLEY: FOLEY, get AC() { return AC; }, SC: SC }; }, analyse: analyse, blend: blend, set: setImmersive, ambient: setAmbient, get state() { return { immersive: immersive, ambient: ambient, reading: reading, idx: idx, targets: targets }; } };
})();
