/* StorySpark richer screens: remembers the chosen genre, shows it on the next screens, gives each character an avatar,
   and adds a slow coloured glow behind the page. Reads the genre's picture, colour and tagline from elegant.css. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); }, html = document.documentElement;
  var chosen = null;

  function glow() {
    var root = document.getElementById('ss-scene'); if (!root || $('#rc-aurora')) return;
    var a = document.createElement('div'); a.id = 'rc-aurora'; a.setAttribute('aria-hidden', 'true'); a.innerHTML = '<i></i><i></i>';
    root.insertBefore(a, $('.ss-vig', root) || null);
  }
  function remember(tile) {
    var cs = getComputedStyle(tile), tag = getComputedStyle(tile, '::after').content || '';
    chosen = { name: ($('b', tile) || tile).textContent.trim(), img: cs.getPropertyValue('--img').trim(), tg: cs.getPropertyValue('--tg').trim(), tag: tag.replace(/^["']|["']$/g, '') };
    if (chosen.tg) html.style.setProperty('--tg', chosen.tg);
    paint();
  }
  var TIER = { tiny: 'Little ones', kids: 'Kids', teens: 'Teens', adult: 'Grown-ups' };
  function bars() {
    ['s-chars', 's-length'].forEach(function (id) {
      var sec = document.getElementById(id); if (!sec || $('.rc-ctx', sec)) return; var h = $('h1', sec); if (!h) return;
      var b = document.createElement('div'); b.className = 'rc-ctx'; b.hidden = true; b.innerHTML = '<i class="rc-thumb"></i><div><b></b><span></span></div><em></em>'; h.insertAdjacentElement('afterend', b);
    });
  }
  function paint() {
    bars();
    document.querySelectorAll('.rc-ctx').forEach(function (b) {
      if (!chosen) { b.hidden = true; return; }
      b.hidden = false; $('b', b).textContent = chosen.name; $('span', b).textContent = chosen.tag; $('em', b).textContent = TIER[html.getAttribute('data-tier')] || '';
      if (chosen.img) b.style.setProperty('--img', chosen.img); if (chosen.tg) b.style.setProperty('--tg', chosen.tg);
    });
  }
  function hue(s) { var h = 0; for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  function monos() {
    document.querySelectorAll('#char-list .char').forEach(function (row) {
      var m = $('.rc-mono', row), inp = $('input', row); if (!inp) return;
      if (!m) { m = document.createElement('span'); m.className = 'rc-mono'; m.setAttribute('aria-hidden', 'true'); row.insertBefore(m, row.firstChild); }
      var v = (inp.value || '').trim(); m.textContent = v ? v.charAt(0).toUpperCase() : '+'; m.classList.toggle('on', !!v); m.style.setProperty('--h', v ? hue(v.toLowerCase()) : 40);
    });
  }
  function boot() {
    glow(); bars();
    var grid = document.getElementById('genre-grid');
    if (grid) grid.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('.tile'); if (t) remember(t); }, true);
    var ages = document.getElementById('age-grid'); if (ages) ages.addEventListener('click', function () { chosen = null; html.style.removeProperty('--tg'); paint(); }, true);
    ['s-chars', 's-length'].forEach(function (id) { var s = document.getElementById(id); if (s) new MutationObserver(function () { if (!s.hidden) { paint(); monos(); } }).observe(s, { attributes: true, attributeFilter: ['hidden'] }); });
    var list = document.getElementById('char-list');
    if (list) { new MutationObserver(monos).observe(list, { childList: true }); list.addEventListener('input', monos); monos(); }
    new MutationObserver(paint).observe(html, { attributes: true, attributeFilter: ['data-tier'] });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
