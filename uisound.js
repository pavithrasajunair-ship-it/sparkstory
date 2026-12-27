/* StorySpark interface sounds for teens, grown-ups and the home page: soft, low and brief, like a felt piano key.
   Little ones and kids keep their playful sounds (sfx.js). Everything is made in the browser; nothing to download.
   Turn all sound effects off with the "Sound effects" button for kids, or set localStorage "storyspark:sfx" to "off". */
(function () {
  'use strict';
  var ac = null, bus = null, last = 0, step = 0, lastAt = 0;
  var SCALE = [392, 440, 523.25, 587.33, 659.25, 783.99];   /* G A C D E G: always sounds gentle together */
  function off() { try { return localStorage.getItem('storyspark:sfx') === 'off'; } catch (e) { return false; } }
  function elegant() { return document.documentElement.classList.contains('ss-el'); }
  function ensure() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return true; }
    var AC = window.AudioContext || window.webkitAudioContext; if (!AC) return false;
    try {
      ac = new AC(); var out = ac.createGain(); out.gain.value = .9; var comp = ac.createDynamicsCompressor(); out.connect(comp); comp.connect(ac.destination);
      bus = ac.createGain(); bus.connect(out);               /* dry */
      var wet = ac.createGain(); wet.gain.value = .35; wet.connect(out);
      [[.041, .34, 2600], [.067, .3, 2100], [.109, .26, 1700]].forEach(function (d) {
        var dl = ac.createDelay(1), fb = ac.createGain(), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = d[2]; dl.delayTime.value = d[0]; fb.gain.value = d[1];
        bus.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(wet);
      });
    } catch (e) { ac = null; return false; }
    return true;
  }
  function key(f, t, vol, dur) {
    var g = ac.createGain(), lp = ac.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(3200, t); lp.frequency.exponentialRampToValueAtTime(700, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    [[1, 'sine', 1], [2, 'triangle', .22], [3, 'sine', .06]].forEach(function (p) { var o = ac.createOscillator(), pg = ac.createGain(); o.type = p[1]; o.frequency.value = f * p[0]; pg.gain.value = p[2]; o.connect(pg); pg.connect(g); o.start(t); o.stop(t + dur + .05); });
    g.connect(lp); lp.connect(bus);
  }
  var SOUND = {
    select: function (t) { var now = Date.now(); step = now - lastAt < 2500 ? (step + 1) % SCALE.length : 0; lastAt = now; key(SCALE[step], t, .05, .55); key(SCALE[step] / 2, t, .03, .7); },
    confirm: function (t) { [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { key(f, t + i * .07, .042, 1.1); }); },
    back: function (t) { key(392, t, .04, .5); key(293.66, t + .07, .035, .6); },
    soft: function (t) { key(SCALE[2], t, .028, .35); }
  };
  function kindOf(el) {
    if (el.id === 'make' || el.id === 'home-start' || el.id === 'chars-next' || el.id === 'daily-go') return 'confirm';
    if (el.classList.contains('back') || el.hasAttribute('data-back')) return 'back';
    if (el.classList.contains('tile') || el.classList.contains('ss-tile') || el.classList.contains('chip') || el.classList.contains('mood') || el.classList.contains('htier') || el.closest('#length-grid,#genre-grid,#age-grid')) return 'select';
    if (el.classList.contains('btn-primary')) return 'confirm';
    return 'soft';
  }
  window.SSUI = { play: function (k) { if (off() || !ensure()) return; try { (SOUND[k] || SOUND.soft)(ac.currentTime + .01); } catch (e) {} } };
  document.addEventListener('click', function (e) {
    if (!elegant() || off()) return;
    var el = e.target.closest && e.target.closest('button,.tile,summary,.steps li,a.btn'); if (!el || el.disabled) return;
    if (el.id === 'ss-music' || el.id === 't-sfx' || el.closest('#rd-dock')) return;
    var n = Date.now(); if (n - last < 110) return; last = n;
    if (!ensure()) return; try { SOUND[kindOf(el)](ac.currentTime + .01); } catch (err) {}
  }, true);
})();
