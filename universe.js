/* StorySpark Universe: every genre and every age group gets its own drawn emblem and colour world.
   Pure DOM + inline SVG, no images. Works on top of the existing app: it only adds elements and classes,
   it never changes what a button does. */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var fine = window.matchMedia && matchMedia('(hover: hover) and (pointer: fine)').matches;

  /* ---------- colour worlds: [light, mid, deep] ---------- */
  var W = {
    fantasy: ['#a78bfa', '#22d3ee', '#2a1a6e'], darkromance: ['#ff3355', '#e7b86a', '#3a0614'], horror: ['#b7d3c4', '#7aa08f', '#0d1a17'],
    romance: ['#ff8fb4', '#ffc8a2', '#5a1736'], mystery: ['#2dd4bf', '#f5a524', '#0b2330'], thriller: ['#ff4d4d', '#94a3b8', '#1b1220'],
    psych: ['#e879f9', '#22d3ee', '#2b0f5e'], scifi: ['#38bdf8', '#f472b6', '#0f1b4d'], humor: ['#fde047', '#fb7185', '#4a1d6e'],
    bedtime: ['#fde68a', '#a5b4fc', '#1c1a5a'], animals: ['#86efac', '#fdba74', '#0f3d2a'], friends: ['#fda4af', '#7dd3fc', '#3b1850'],
    hero: ['#fbbf24', '#fb923c', '#10275e'], adventure: ['#fbbf24', '#2dd4bf', '#5a2410'], drama: ['#ff5252', '#f5d0a0', '#2d0a4e'], history: ['#e7b86a', '#c084fc', '#3a2208'],
    other: ['#c4b5fd', '#f0abfc', '#241a52'],
    tiny: ['#c7d2fe', '#fbcfe8', '#2a2a7a'], kids: ['#fde047', '#5eead4', '#1e3a8a'], teens: ['#f0abfc', '#67e8f9', '#3b0f6e'], adult: ['#ff3d5a', '#e7b86a', '#220611']
  };
  var MAP = [
    ['darkromance', /dark\s*romance|gothic|romantasy|forbidden/i], ['horror', /horror|scary|spooky|creepy|ghost|haunt/i], ['psych', /psycholog|mind|twist/i],
    ['thriller', /thriller|suspense|crime/i], ['humor', /humou?r|funny|silly|comed|laugh|joke/i], ['romance', /romance|romcom|love/i],
    ['fantasy', /fantasy|magic|fairy|dragon|wizard|myth/i], ['mystery', /mystery|detective|whodunit|clue/i], ['scifi', /sci-?fi|space|robot|future|dystop|alien|tech/i],
    ['bedtime', /bedtime|sleep|lullaby|cozy|calm|dream/i], ['animals', /animal|pet|forest|nature|farm/i], ['friends', /friend|kind|school|family|feel/i],
    ['hero', /hero|power|brave/i], ['adventure', /advent|quest|treasure|explor|journey/i], ['history', /histor|period/i], ['drama', /drama|real/i]
  ];
  function keyOf(t) { t = t || ''; for (var i = 0; i < MAP.length; i++) if (MAP[i][1].test(t)) return MAP[i][0]; return 'other'; }

  /* ---------- tiny SVG helpers ---------- */
  var uid = 0;
  function lin(id, a, b, x1, y1, x2, y2) { return '<linearGradient id="' + id + '" x1="' + (x1 || 0) + '" y1="' + (y1 || 0) + '" x2="' + (x2 == null ? 1 : x2) + '" y2="' + (y2 == null ? 1 : y2) + '"><stop offset="0" stop-color="' + a + '"/><stop offset="1" stop-color="' + b + '"/></linearGradient>'; }
  function rad(id, a, b, ao, bo) { return '<radialGradient id="' + id + '" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="' + a + '" stop-opacity="' + (ao == null ? 1 : ao) + '"/><stop offset="1" stop-color="' + b + '" stop-opacity="' + (bo == null ? 1 : bo) + '"/></radialGradient>'; }
  function star(x, y, s, f, o) { return '<path d="M' + x + ' ' + (y - s) + 'Q' + x + ' ' + y + ' ' + (x + s) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y + s) + 'Q' + x + ' ' + y + ' ' + (x - s) + ' ' + y + 'Q' + x + ' ' + y + ' ' + x + ' ' + (y - s) + 'Z" fill="' + f + '" opacity="' + (o == null ? 1 : o) + '"/>'; }
  function heart(cx, cy, s) { return 'M' + cx + ' ' + (cy + s * .9) + 'C' + (cx - s * 1.6) + ' ' + (cy - s * .2) + ' ' + (cx - s * .7) + ' ' + (cy - s * 1.3) + ' ' + cx + ' ' + (cy - s * .4) + 'C' + (cx + s * .7) + ' ' + (cy - s * 1.3) + ' ' + (cx + s * 1.6) + ' ' + (cy - s * .2) + ' ' + cx + ' ' + (cy + s * .9) + 'Z'; }
  function rng(seed) { var s = seed >>> 0 || 1; return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }
  function layer(n, inner) { return '<g class="uvl uvl' + n + '">' + inner + '</g>'; }
  function halo(id, c) { return '<defs>' + rad(id, c, c, .6, 0) + '</defs><circle cx="100" cy="100" r="92" fill="url(#' + id + ')"/>'; }

  /* ---------- the emblems (viewBox 0 0 200 200) ---------- */
  var ART = {
    fantasy: function (u, c) {
      var runes = '', i; for (i = 0; i < 16; i++) { var a = i / 16 * 6.283, r = 76; runes += '<path d="M' + (100 + Math.cos(a) * r).toFixed(1) + ' ' + (100 + Math.sin(a) * r).toFixed(1) + 'l' + (Math.cos(a + 1.2) * (i % 2 ? 5 : 8)).toFixed(1) + ' ' + (Math.sin(a + 1.2) * (i % 2 ? 5 : 8)).toFixed(1) + '" stroke="' + c[1] + '" stroke-width="2" stroke-linecap="round" opacity=".8"/>'; }
      return halo(u + 'h', c[0]) + '<defs>' + rad(u + 'o', '#ffffff', c[0], 1, 1) + lin(u + 's', c[1], c[2], 0, 0, 1, 1) + lin(u + 't', c[0], c[2], 0, 0, 0, 1) + '</defs>' +
        layer(1, '<g transform="rotate(-18 100 100)"><ellipse cx="100" cy="100" rx="78" ry="24" fill="none" stroke="' + c[1] + '" stroke-width="2" opacity=".7" stroke-dasharray="3 7"/></g>' + runes) +
        layer(2, '<circle cx="100" cy="88" r="40" fill="url(#' + u + 'o)"/><circle cx="100" cy="88" r="40" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="1.5"/><path d="M82 78q18-22 40-6" stroke="#fff" stroke-opacity=".7" stroke-width="3" fill="none" stroke-linecap="round"/>') +
        layer(3, '<path d="M100 196L80 146L100 118L120 146Z" fill="url(#' + u + 't)"/><path d="M100 196L100 118L120 146Z" fill="#000" opacity=".22"/><path d="M70 196L56 160L72 140L84 170Z" fill="url(#' + u + 's)" opacity=".9"/><path d="M130 196L146 156L130 140L118 172Z" fill="url(#' + u + 's)" opacity=".9"/>' + star(40, 50, 9, '#fff') + star(160, 40, 6, c[1]) + star(158, 120, 8, '#fff', .9) + star(36, 130, 5, c[1]));
    },
    darkromance: function (u, c) {
      var p = '', i; for (i = 0; i < 6; i++) p += '<ellipse cx="100" cy="76" rx="' + (30 - i * 2) + '" ry="' + (44 - i * 3) + '" transform="rotate(' + i * 60 + ' 100 100)" fill="url(#' + u + 'p)" stroke="#2a0510" stroke-width="1.2" opacity="' + (.96 - i * .03) + '"/>';
      return halo(u + 'h', c[0]) + '<defs>' + rad(u + 'p', '#ff4a66', '#6e0a1f') + lin(u + 'g', c[1], '#8a5a14', 0, 0, 1, 1) + '</defs>' +
        layer(1, '<circle cx="100" cy="100" r="80" fill="none" stroke="url(#' + u + 'g)" stroke-width="2.5"/><circle cx="100" cy="100" r="72" fill="none" stroke="' + c[1] + '" stroke-width="1" stroke-dasharray="1 6" stroke-linecap="round" opacity=".8"/>') +
        layer(2, '<path d="M100 120C98 150 112 170 104 196" stroke="#0c2a1a" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M101 150l-14-8 10 14zM106 172l14-10-12 16z" fill="#0c2a1a"/>' + '<g transform="translate(0 -8)">' + p + '</g><path d="M100 100c-10 0-12-12-2-14 12-2 16 14 2 18-14 2-20-14-8-24" fill="none" stroke="#2a0510" stroke-width="2"/>') +
        layer(3, '<ellipse cx="42" cy="150" rx="6" ry="10" transform="rotate(-30 42 150)" fill="#b3122e"/><ellipse cx="160" cy="62" rx="5" ry="9" transform="rotate(28 160 62)" fill="#d9203e"/><ellipse cx="156" cy="158" rx="5" ry="8" transform="rotate(-10 156 158)" fill="#8c0f27"/>' + star(30, 56, 7, c[1]) + star(168, 112, 5, c[1]));
    },
    horror: function (u, c) {
      return halo(u + 'h', c[0]) + '<defs>' + rad(u + 'm', '#ffffff', '#b8cfc2') + '<filter id="' + u + 'b"><feGaussianBlur stdDeviation="6"/></filter></defs>' +
        layer(1, '<circle cx="112" cy="74" r="42" fill="url(#' + u + 'm)"/><circle cx="100" cy="66" r="7" fill="#9bb5a8" opacity=".5"/><circle cx="124" cy="88" r="5" fill="#9bb5a8" opacity=".5"/><circle cx="118" cy="56" r="3.5" fill="#9bb5a8" opacity=".5"/>') +
        layer(2, '<path d="M44 200C46 170 52 150 50 120C48 96 40 84 28 70M50 128C62 112 72 108 84 82M50 150C38 140 30 136 18 138M52 112C70 100 88 108 98 98" stroke="#06100d" stroke-width="7" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M84 82l8-12M28 70l-10-4M98 98l12-4M18 138l-8 6" stroke="#06100d" stroke-width="3.5" stroke-linecap="round"/><g fill="#06100d"><path d="M150 40q8-10 16 0q-8-3-16 0zM170 62q6-8 12 0q-6-2-12 0z"/></g>') +
        layer(3, '<ellipse cx="60" cy="178" rx="70" ry="14" fill="#cfe3d8" opacity=".35" filter="url(#' + u + 'b)"/><ellipse cx="150" cy="170" rx="60" ry="12" fill="#cfe3d8" opacity=".3" filter="url(#' + u + 'b)"/>');
    },
    romance: function (u, c) {
      var pet = '', i, r = rng(7); for (i = 0; i < 7; i++) { var a = i / 7 * 6.283; pet += '<ellipse cx="' + (100 + Math.cos(a) * 80).toFixed(1) + '" cy="' + (100 + Math.sin(a) * 66).toFixed(1) + '" rx="5" ry="9" transform="rotate(' + (a * 57 + 40).toFixed(0) + ' ' + (100 + Math.cos(a) * 80).toFixed(1) + ' ' + (100 + Math.sin(a) * 66).toFixed(1) + ')" fill="' + c[1] + '" opacity=".75"/>'; }
      return halo(u + 'h', c[0]) + '<defs>' + lin(u + 'a', '#ffb3cc', '#e0457a', 0, 0, 1, 1) + lin(u + 'b', '#ffd6a8', '#f0709a', 1, 0, 0, 1) + '</defs>' + layer(1, pet) +
        layer(2, '<path d="' + heart(84, 92, 38) + '" fill="url(#' + u + 'a)"/><path d="' + heart(118, 108, 34) + '" fill="url(#' + u + 'b)" opacity=".92"/><path d="M62 74q10-14 26-10" stroke="#fff" stroke-opacity=".7" stroke-width="3" fill="none" stroke-linecap="round"/>') +
        layer(3, star(38, 40, 8, '#fff') + star(168, 56, 6, c[1]) + star(160, 158, 9, '#fff', .9) + star(44, 164, 5, c[1]) + '<path d="' + heart(170, 100, 7) + '" fill="' + c[0] + '" opacity=".8"/>');
    },
    mystery: function (u, c) {
      return halo(u + 'h', c[0]) + '<defs>' + lin(u + 'c', c[1], 'transparent', .5, 0, .5, 1) + rad(u + 'g', '#7ff5e6', '#0b2330', .55, .9) + lin(u + 'k', c[1], '#a45f00', 0, 0, 1, 1) + '<filter id="' + u + 'b"><feGaussianBlur stdDeviation="5"/></filter></defs>' +
        layer(1, '<path d="M100 0L160 200H40Z" fill="url(#' + u + 'c)" opacity=".28"/>') +
        layer(2, '<rect x="120" y="128" width="16" height="64" rx="8" transform="rotate(-40 128 160)" fill="url(#' + u + 'k)"/><circle cx="92" cy="92" r="46" fill="url(#' + u + 'g)"/><circle cx="92" cy="92" r="46" fill="none" stroke="url(#' + u + 'k)" stroke-width="9"/><circle cx="92" cy="92" r="46" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/><circle cx="92" cy="82" r="9" fill="#04131c"/><path d="M87 86h10l6 24H81z" fill="#04131c"/>') +
        layer(3, '<ellipse cx="60" cy="184" rx="80" ry="12" fill="#bfeee8" opacity=".25" filter="url(#' + u + 'b)"/><ellipse cx="150" cy="176" rx="50" ry="10" fill="#bfeee8" opacity=".2" filter="url(#' + u + 'b)"/>' + star(160, 40, 6, c[1]) + star(36, 52, 5, '#fff'));
    },
    thriller: function (u, c) {
      return halo(u + 'h', c[0]) + '<defs>' + lin(u + 'r', '#ff6b6b', '#8f1020', 0, 0, 1, 1) + '</defs>' +
        layer(1, '<circle cx="100" cy="100" r="74" fill="none" stroke="' + c[1] + '" stroke-width="2.5" stroke-dasharray="14 8"/><circle cx="100" cy="100" r="46" fill="none" stroke="#fff" stroke-opacity=".6" stroke-width="2"/><path d="M100 10V70M100 130V190M10 100H70M130 100H190" stroke="#fff" stroke-opacity=".7" stroke-width="2.5"/>') +
        layer(2, '<circle cx="100" cy="100" r="9" fill="url(#' + u + 'r)"/><circle cx="100" cy="100" r="18" fill="none" stroke="#ff6b6b" stroke-width="2"/>') +
        layer(3, '<path d="M20 150L190 40L196 54L30 168Z" fill="url(#' + u + 'r)" opacity=".88"/><path d="M20 150L190 40" stroke="#fff" stroke-opacity=".6" stroke-width="1.4"/>' + star(40, 40, 6, '#fff') + star(166, 160, 7, c[1]));
    },
    psych: function (u, c) {
      var d = '', d2 = '', i; for (i = 0; i < 90; i++) { var a = i * .22, r = 3 + i * .95; d += (i ? 'L' : 'M') + (100 + Math.cos(a) * r).toFixed(1) + ' ' + (100 + Math.sin(a) * r).toFixed(1); d2 += (i ? 'L' : 'M') + (100 + Math.cos(a + 3.14) * r).toFixed(1) + ' ' + (100 + Math.sin(a + 3.14) * r).toFixed(1); }
      return halo(u + 'h', c[0]) + layer(1, '<path d="' + d + '" fill="none" stroke="' + c[0] + '" stroke-width="3.5" stroke-linecap="round"/><path d="' + d2 + '" fill="none" stroke="' + c[1] + '" stroke-width="3.5" stroke-linecap="round" opacity=".85"/>') +
        layer(2, '<path d="M30 100Q100 40 170 100Q100 160 30 100Z" fill="#12052b" stroke="#fff" stroke-opacity=".8" stroke-width="2"/><circle cx="100" cy="100" r="19" fill="' + c[1] + '"/><circle cx="100" cy="100" r="8" fill="#0a0220"/><circle cx="94" cy="94" r="3" fill="#fff"/>') +
        layer(3, star(38, 46, 7, '#fff') + star(166, 150, 6, c[1]) + star(158, 40, 5, '#fff'));
    },
    scifi: function (u, c) {
      var r = rng(11), s = '', i; for (i = 0; i < 12; i++) s += '<circle cx="' + (r() * 190 + 5).toFixed(0) + '" cy="' + (r() * 190 + 5).toFixed(0) + '" r="' + (r() * 1.6 + .6).toFixed(1) + '" fill="#fff" opacity="' + (r() * .6 + .3).toFixed(2) + '"/>';
      return halo(u + 'h', c[0]) + '<defs>' + rad(u + 'p', '#9be4ff', '#2a2f8f') + lin(u + 'r', c[1], c[0], 0, 0, 1, 0) + '</defs>' + layer(1, s) +
        layer(2, '<g transform="rotate(-22 100 100)"><ellipse cx="100" cy="100" rx="86" ry="22" fill="none" stroke="url(#' + u + 'r)" stroke-width="6" opacity=".6"/></g><circle cx="100" cy="100" r="46" fill="url(#' + u + 'p)"/><path d="M60 92q40 14 80-6M56 112q44 12 88-8" stroke="#fff" stroke-opacity=".28" stroke-width="5" fill="none"/><g transform="rotate(-22 100 100)"><path d="M14 100A86 22 0 0 0 186 100" fill="none" stroke="url(#' + u + 'r)" stroke-width="6"/></g>') +
        layer(3, '<ellipse cx="100" cy="100" rx="98" ry="60" transform="rotate(30 100 100)" fill="none" stroke="#fff" stroke-opacity=".25"/><circle cx="170" cy="62" r="7" fill="' + c[1] + '"/>' + star(36, 48, 7, '#fff') + star(160, 162, 6, '#fff'));
    },
    humor: function (u, c) {
      var r = rng(5), s = '', i, cols = [c[0], c[1], '#34d399', '#60a5fa', '#fff']; for (i = 0; i < 22; i++) { var x = r() * 190 + 5, y = r() * 190 + 5, k = i % 3, f = cols[i % 5], a = (r() * 360).toFixed(0); s += k === 0 ? '<rect x="' + x.toFixed(0) + '" y="' + y.toFixed(0) + '" width="12" height="6" rx="2" transform="rotate(' + a + ' ' + x.toFixed(0) + ' ' + y.toFixed(0) + ')" fill="' + f + '"/>' : k === 1 ? '<circle cx="' + x.toFixed(0) + '" cy="' + y.toFixed(0) + '" r="4.5" fill="' + f + '"/>' : '<path d="M' + x.toFixed(0) + ' ' + y.toFixed(0) + 'l8 14h-16z" transform="rotate(' + a + ' ' + x.toFixed(0) + ' ' + y.toFixed(0) + ')" fill="' + f + '"/>'; }
      return halo(u + 'h', c[0]) + '<defs>' + rad(u + 'f', '#fff7a8', '#fb923c') + '</defs>' + layer(1, s) +
        layer(2, '<circle cx="100" cy="100" r="50" fill="url(#' + u + 'f)"/><circle cx="82" cy="88" r="6" fill="#3b1a05"/><circle cx="118" cy="88" r="6" fill="#3b1a05"/><path d="M72 108Q100 144 128 108" stroke="#3b1a05" stroke-width="6" fill="none" stroke-linecap="round"/><path d="M130 52l12-18" stroke="' + c[1] + '" stroke-width="5" stroke-linecap="round"/>') +
        layer(3, star(30, 40, 8, '#fff') + star(172, 164, 8, c[0]));
    },
    bedtime: function (u, c) {
      return halo(u + 'h', c[1]) + '<defs>' + lin(u + 'm', '#fff6c9', '#f0c35c', 0, 0, 1, 1) + '</defs>' +
        layer(1, star(34, 50, 8, '#fff') + star(166, 40, 6, '#fff') + star(150, 96, 5, c[0]) + star(40, 120, 5, c[0]) + star(176, 150, 7, '#fff', .8)) +
        layer(2, '<path d="M126 36A62 62 0 1 0 150 132A52 52 0 1 1 126 36Z" fill="url(#' + u + 'm)"/><path d="M104 62q-14 22-6 48" stroke="#fff" stroke-opacity=".5" stroke-width="3" fill="none" stroke-linecap="round"/>') +
        layer(3, '<g fill="#e6e8ff" opacity=".92"><circle cx="58" cy="164" r="16"/><circle cx="84" cy="156" r="22"/><circle cx="112" cy="166" r="15"/><rect x="42" y="164" width="84" height="16" rx="8"/></g><g fill="#c4c8ff" opacity=".7"><circle cx="150" cy="178" r="10"/><rect x="132" y="178" width="38" height="10" rx="5"/></g>');
    },
    animals: function (u, c) {
      var lf = function (x, y, a, f) { return '<path d="M0 0C10-20 34-20 40 0 34 20 10 20 0 0Z" transform="translate(' + x + ' ' + y + ') rotate(' + a + ') scale(1.3)" fill="' + f + '"/>'; };
      return halo(u + 'h', c[0]) + '<defs>' + rad(u + 'p', '#ffd29a', '#f06a1a') + lin(u + 'l', '#6ee7a0', '#167a46', 0, 0, 1, 1) + '</defs>' +
        layer(1, lf(20, 170, -50, 'url(#' + u + 'l)') + lf(150, 176, -130, 'url(#' + u + 'l)') + lf(170, 60, -150, '#2f9e63') + lf(14, 60, 40, '#2f9e63')) +
        layer(2, '<ellipse cx="100" cy="128" rx="38" ry="31" fill="url(#' + u + 'p)"/><ellipse cx="56" cy="92" rx="14" ry="19" transform="rotate(-24 56 92)" fill="url(#' + u + 'p)"/><ellipse cx="82" cy="68" rx="14" ry="20" transform="rotate(-8 82 68)" fill="url(#' + u + 'p)"/><ellipse cx="118" cy="68" rx="14" ry="20" transform="rotate(8 118 68)" fill="url(#' + u + 'p)"/><ellipse cx="144" cy="92" rx="14" ry="19" transform="rotate(24 144 92)" fill="url(#' + u + 'p)"/><path d="M80 118q20-10 40 0" stroke="#fff" stroke-opacity=".45" stroke-width="4" fill="none" stroke-linecap="round"/>') +
        layer(3, '<g fill="' + c[1] + '" opacity=".55"><ellipse cx="40" cy="30" rx="6" ry="5"/><circle cx="30" cy="20" r="2.5"/><circle cx="40" cy="16" r="2.5"/><circle cx="50" cy="20" r="2.5"/></g>' + star(166, 30, 7, '#fff'));
    },
    friends: function (u, c) {
      return halo(u + 'h', c[0]) + '<defs>' + lin(u + 'a', c[0], '#e11d48', 0, 0, 1, 1) + lin(u + 'b', c[1], '#2563eb', 0, 0, 1, 1) + lin(u + 'c', '#fde047', '#f59e0b', 0, 0, 1, 1) + '</defs>' +
        layer(1, '<circle cx="76" cy="84" r="46" fill="none" stroke="url(#' + u + 'a)" stroke-width="14"/><circle cx="126" cy="84" r="46" fill="none" stroke="url(#' + u + 'b)" stroke-width="14" style="mix-blend-mode:screen"/><circle cx="101" cy="126" r="46" fill="none" stroke="url(#' + u + 'c)" stroke-width="14" style="mix-blend-mode:screen"/>') +
        layer(2, '<path d="' + heart(101, 104, 12) + '" fill="#fff"/>') + layer(3, star(34, 36, 7, '#fff') + star(168, 40, 6, c[1]) + star(168, 164, 8, '#fff', .9) + star(32, 166, 5, c[0]));
    },
    hero: function (u, c) {
      var rays = '', i; for (i = 0; i < 12; i++) rays += '<rect x="97" y="6" width="6" height="40" rx="3" transform="rotate(' + i * 30 + ' 100 100)" fill="' + c[0] + '" opacity="' + (i % 2 ? .45 : .8) + '"/>';
      return halo(u + 'h', c[1]) + '<defs>' + lin(u + 's', '#3b82f6', '#10275e', 0, 0, 1, 1) + lin(u + 'b', '#fff3a6', '#f59e0b', 0, 0, 0, 1) + '</defs>' + layer(1, rays) +
        layer(2, '<path d="M100 40L152 58V104C152 134 128 154 100 166C72 154 48 134 48 104V58Z" fill="url(#' + u + 's)" stroke="' + c[0] + '" stroke-width="5" stroke-linejoin="round"/><path d="M100 40L152 58V104C152 134 128 154 100 166Z" fill="#000" opacity=".2"/>') +
        layer(3, '<path d="M108 62L82 106H98L90 144L120 96H103Z" fill="url(#' + u + 'b)" stroke="#fff" stroke-opacity=".6" stroke-width="1.5" stroke-linejoin="round"/>' + star(36, 48, 7, '#fff') + star(166, 160, 6, c[0]));
    },
    adventure: function (u, c) {
      var tick = '', i; for (i = 0; i < 24; i++) tick += '<path d="M100 20v' + (i % 6 ? 6 : 12) + '" transform="rotate(' + i * 15 + ' 100 100)" stroke="#fff" stroke-opacity=".7" stroke-width="2"/>';
      return halo(u + 'h', c[1]) + '<defs>' + lin(u + 'n', '#ff6b4a', '#b3261e', 0, 0, 0, 1) + lin(u + 'g', c[0], '#a45f00', 0, 0, 1, 1) + '</defs>' +
        layer(1, '<ellipse cx="100" cy="100" rx="94" ry="64" fill="none" stroke="' + c[1] + '" stroke-opacity=".55" stroke-width="1.5"/><ellipse cx="100" cy="100" rx="78" ry="50" fill="none" stroke="' + c[1] + '" stroke-opacity=".4" stroke-width="1.5"/><path d="M8 150Q50 110 90 140T190 70" stroke="' + c[0] + '" stroke-width="3" fill="none" stroke-dasharray="2 8" stroke-linecap="round"/>') +
        layer(2, '<circle cx="100" cy="100" r="62" fill="#0b1f2a" stroke="url(#' + u + 'g)" stroke-width="7"/>' + tick + '<path d="M100 38L112 100L100 162L88 100Z" fill="#fff" opacity=".9"/><path d="M100 38L112 100H88Z" fill="url(#' + u + 'n)"/><path d="M38 100L100 88L162 100L100 112Z" fill="#fff" opacity=".45"/><circle cx="100" cy="100" r="7" fill="url(#' + u + 'g)"/>') +
        layer(3, '<path d="M152 40V16M152 18h22l-6 8 6 8h-22" stroke="' + c[0] + '" stroke-width="3" fill="' + c[0] + '" stroke-linejoin="round"/>' + star(30, 40, 7, '#fff') + star(36, 166, 6, c[1]));
    },
    history: function (u, c) {
      return halo(u + 'h', c[1]) + '<defs>' + lin(u + 'g', c[1], '#8a5a14', 0, 0, 1, 1) + lin(u + 's', '#ffe9b0', '#d49a2a', 0, 0, 0, 1) + '</defs>' +
        layer(1, '<path d="M36 150Q20 100 40 60M164 150Q180 100 160 60" stroke="' + c[0] + '" stroke-width="3" fill="none" stroke-dasharray="2 9" stroke-linecap="round"/>') +
        layer(2, '<path d="M64 30H136M64 170H136" stroke="url(#' + u + 'g)" stroke-width="10" stroke-linecap="round"/><path d="M70 36C70 80 98 90 100 100C102 110 130 120 130 164H70C70 120 98 110 100 100C102 90 130 80 130 36Z" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="3" stroke-linejoin="round"/><path d="M78 40H122C118 70 104 84 100 96C96 84 82 70 78 40Z" fill="#0b0618" opacity=".55"/><path d="M82 160C84 138 94 128 100 120C106 128 116 138 118 160Z" fill="url(#' + u + 's)"/>') +
        layer(3, '<path d="M100 100V120" stroke="url(#' + u + 's)" stroke-width="3"/>' + star(40, 44, 7, '#fff') + star(166, 150, 6, c[1]) + star(158, 44, 5, '#fff'));
    },
    drama: function (u, c) {
      return halo(u + 'h', c[1]) + '<defs>' + lin(u + 'c', '#ff6b6b', '#7a0a14', 0, 0, 1, 0) + lin(u + 'q', c[1], 'transparent', .5, 0, .5, 1) + '</defs>' +
        layer(1, '<path d="M100 0L150 200H50Z" fill="url(#' + u + 'q)" opacity=".3"/>') +
        layer(2, '<ellipse cx="78" cy="108" rx="34" ry="40" fill="#f5e3c6"/><path d="M60 98q8-8 16 0M80 98q8-8 16 0" stroke="#2d0a4e" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M62 126q16 16 32 0" stroke="#2d0a4e" stroke-width="4" fill="none" stroke-linecap="round"/><ellipse cx="124" cy="96" rx="32" ry="38" fill="#e7b86a" transform="rotate(10 124 96)"/><path d="M108 94q8 8 16 0M126 90q8 8 16 0" stroke="#2d0a4e" stroke-width="4" fill="none" stroke-linecap="round"/><path d="M110 116q16-12 32-2" stroke="#2d0a4e" stroke-width="4" fill="none" stroke-linecap="round"/>') +
        layer(3, '<path d="M0 0H44C34 50 52 120 28 200H0Z" fill="url(#' + u + 'c)"/><path d="M200 0H156C166 50 148 120 172 200H200Z" fill="url(#' + u + 'c)"/><path d="M14 0Q10 90 18 200M30 0Q24 90 34 200" stroke="#000" stroke-opacity=".25" stroke-width="3" fill="none"/>' + star(100, 30, 6, '#fff'));
    },
    other: function (u, c) {
      return halo(u + 'h', c[0]) + '<defs>' + rad(u + 'o', '#fff', c[0]) + '</defs>' + layer(1, '<g transform="rotate(-20 100 100)"><ellipse cx="100" cy="100" rx="80" ry="26" fill="none" stroke="' + c[1] + '" stroke-width="2" opacity=".7"/></g>') + layer(2, '<circle cx="100" cy="100" r="40" fill="url(#' + u + 'o)"/>') + layer(3, star(40, 50, 8, '#fff') + star(160, 150, 7, c[1]));
    },
    /* age groups */
    tiny: function (u, c) {
      return halo(u + 'h', c[1]) + '<defs>' + rad(u + 'a', '#fff', c[0]) + rad(u + 'b', '#fff', c[1]) + rad(u + 'c', '#fff', '#a7f3d0') + '</defs>' +
        layer(1, '<circle cx="70" cy="110" r="46" fill="url(#' + u + 'a)" opacity=".95"/><circle cx="130" cy="96" r="38" fill="url(#' + u + 'b)" opacity=".95"/>') +
        layer(2, '<circle cx="104" cy="144" r="28" fill="url(#' + u + 'c)"/><path d="M100 30A22 22 0 1 0 114 70A18 18 0 1 1 100 30Z" fill="#fff6c9"/>') + layer(3, star(36, 46, 8, '#fff') + star(166, 48, 6, '#fff') + star(160, 152, 7, c[0]) + star(40, 160, 5, c[1]));
    },
    kids: function (u, c) {
      var rays = '', i; for (i = 0; i < 10; i++) rays += '<path d="M100 100L' + (100 + Math.cos(i * .628) * 88).toFixed(0) + ' ' + (100 + Math.sin(i * .628) * 88).toFixed(0) + '" stroke="' + (i % 2 ? c[1] : c[0]) + '" stroke-width="10" stroke-linecap="round" opacity=".7"/>';
      return halo(u + 'h', c[0]) + '<defs>' + lin(u + 's', '#fff7a8', '#f59e0b', 0, 0, 1, 1) + '</defs>' + layer(1, rays) +
        layer(2, '<path d="M100 36L116 80L162 82L126 110L138 154L100 128L62 154L74 110L38 82L84 80Z" fill="url(#' + u + 's)" stroke="#fff" stroke-width="3" stroke-linejoin="round"/>') +
        layer(3, '<path d="M24 160C60 120 90 190 130 150S176 150 184 120" stroke="' + c[1] + '" stroke-width="9" fill="none" stroke-linecap="round"/>' + star(34, 40, 8, '#fff') + star(170, 36, 6, c[0]));
    },
    teens: function (u, c) {
      return halo(u + 'h', c[0]) + '<defs>' + lin(u + 'p', '#ffffff', '#b794f4', 0, 0, 1, 1) + lin(u + 'a', c[0], c[1], 0, 0, 1, 0) + '</defs>' +
        layer(1, '<path d="M20 112L82 104" stroke="#fff" stroke-width="4" stroke-linecap="round"/><path d="M118 104L190 70" stroke="#f87171" stroke-width="5" stroke-linecap="round"/><path d="M118 108L196 108" stroke="#fde047" stroke-width="5" stroke-linecap="round"/><path d="M118 112L190 146" stroke="#4ade80" stroke-width="5" stroke-linecap="round"/><path d="M116 116L176 178" stroke="' + c[1] + '" stroke-width="5" stroke-linecap="round"/>') +
        layer(2, '<path d="M100 40L158 140H42Z" fill="url(#' + u + 'p)" fill-opacity=".35" stroke="url(#' + u + 'a)" stroke-width="5" stroke-linejoin="round"/><path d="M100 40L158 140H100Z" fill="#fff" opacity=".18"/>') +
        layer(3, star(36, 40, 7, '#fff') + star(168, 40, 6, c[1]) + star(34, 164, 6, c[0]));
    },
    adult: function (u, c) {
      return halo(u + 'h', c[0]) + '<defs>' + rad(u + 'o', '#5b1630', '#0a0207') + lin(u + 'g', '#f6e3a8', '#a97f2e', 0, 0, 1, 1) + '</defs>' +
        layer(1, '<circle cx="100" cy="100" r="84" fill="none" stroke="url(#' + u + 'g)" stroke-width="2" stroke-dasharray="1 7" stroke-linecap="round"/>') +
        layer(2, '<circle cx="100" cy="100" r="58" fill="url(#' + u + 'o)" stroke="url(#' + u + 'g)" stroke-width="4"/><path d="M86 52Q70 90 100 100T104 150" stroke="' + c[0] + '" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M76 74q12-14 30-12" stroke="#fff" stroke-opacity=".25" stroke-width="4" fill="none" stroke-linecap="round"/>') +
        layer(3, '<path d="M100 20C110 36 118 40 110 52C106 44 100 46 100 54C94 44 96 32 100 20Z" fill="' + c[0] + '"/>' + star(34, 46, 6, c[1]) + star(168, 150, 7, c[1]) + star(40, 160, 5, '#fff'));
    }
  };
  function emblem(key) {
    var f = ART[key] || ART.other, c = W[key] || W.other, u = 'u' + (++uid) + '_';
    return '<svg viewBox="0 0 200 200" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">' + f(u, c) + '</svg>';
  }
  function paint(el, key) { var c = W[key] || W.other; el.style.setProperty('--c1', c[0]); el.style.setProperty('--c2', c[1]); el.style.setProperty('--c3', c[2]); el.setAttribute('data-uv', key); }
  window.UV = { emblem: emblem, keyOf: keyOf, paint: paint, worlds: W };

  /* ---------- world (background) ---------- */
  var root = document.documentElement, bg;
  function buildBg() {
    bg = document.createElement('div'); bg.id = 'uv-bg'; bg.setAttribute('aria-hidden', 'true');
    bg.innerHTML = '<i class="a1"></i><i class="a2"></i><i class="a3"></i><i class="stars"></i><i class="stars s2"></i><i class="vig"></i>';
    document.body.insertBefore(bg, document.body.firstChild);
  }
  function world(key) { var c = W[key] || W.other; root.style.setProperty('--w1', c[0]); root.style.setProperty('--w2', c[1]); root.style.setProperty('--w3', c[2]); root.setAttribute('data-world', key); }
  function currentKey() { var s = window.SSScene && SSScene._state; var k = s && (s.locked || s.key); if (k && k !== 'default' && W[k]) return k; return null; }

  /* ---------- dress tiles ---------- */
  function dressTile(b, key) {
    if (b.classList.contains('uv')) return;
    b.classList.add('uv'); paint(b, key);
    var old = b.querySelector('.big'); if (old) old.hidden = true;
    $$('.ss-art', b).forEach(function (n) { n.hidden = true; });
    var a = document.createElement('span'); a.className = 'uv-art'; a.setAttribute('aria-hidden', 'true'); a.innerHTML = emblem(key);
    var sh = document.createElement('i'); sh.className = 'uv-sheen';
    b.insertBefore(sh, b.firstChild); b.insertBefore(a, b.firstChild);
    b.addEventListener('pointerenter', function () { world(key); });
    b.addEventListener('focus', function () { world(key); });
  }
  function dressGrids() {
    $$('#age-grid > .tile').forEach(function (b) { dressTile(b, b.dataset.tier || 'other'); });
    $$('#genre-grid > .tile').forEach(function (b) { var n = b.querySelector('b'); dressTile(b, keyOf(n ? n.textContent : b.textContent)); });
  }
  function pointerLight(grid) {
    if (!grid || !fine) return;
    grid.addEventListener('pointermove', function (e) {
      var t = e.target.closest && e.target.closest('.tile.uv'); if (!t) return;
      var r = t.getBoundingClientRect(), px = (e.clientX - r.left) / r.width, py = (e.clientY - r.top) / r.height;
      t.style.setProperty('--mx', ((px - .5) * 2).toFixed(2)); t.style.setProperty('--my', ((py - .5) * 2).toFixed(2));
      t.style.setProperty('--gx', (px * 100).toFixed(0) + '%'); t.style.setProperty('--gy', (py * 100).toFixed(0) + '%');
      t.style.setProperty('--rx', (-(py - .5) * 9).toFixed(2) + 'deg'); t.style.setProperty('--ry', ((px - .5) * 11).toFixed(2) + 'deg');
    });
    grid.addEventListener('pointerout', function (e) {
      var t = e.target.closest && e.target.closest('.tile.uv'); if (!t || (e.relatedTarget && t.contains(e.relatedTarget))) return;
      ['--mx', '--my', '--rx', '--ry'].forEach(function (p) { t.style.setProperty(p, '0'); });
    });
  }
  function watch(sel, fn) { var el = $(sel); if (!el) return; new MutationObserver(function () { clearTimeout(el._uvT); el._uvT = setTimeout(fn, 30); }).observe(el, { childList: true, subtree: sel === '#cover' }); fn(); }

  /* ---------- home ---------- */
  function dressHome() {
    $$('.hslide').forEach(function (f) {
      if (f.querySelector('.uv-hero-art')) return;
      var key = keyOf((f.querySelector('.htag') || {}).textContent); paint(f, key);
      var a = document.createElement('div'); a.className = 'uv-hero-art'; a.setAttribute('aria-hidden', 'true'); a.innerHTML = emblem(key);
      f.insertBefore(a, f.firstChild);
    });
    $$('.mood').forEach(function (m) {
      if (m.classList.contains('uv')) return; var n = m.querySelector('b'); var key = keyOf(n ? n.textContent : ''); m.classList.add('uv'); paint(m, key);
      var im = m.querySelector('img'); if (im) im.hidden = true;
      var a = document.createElement('span'); a.className = 'uv-art'; a.setAttribute('aria-hidden', 'true'); a.innerHTML = emblem(key); m.insertBefore(a, m.firstChild);
      m.addEventListener('pointerenter', function () { world(key); });
    });
    $$('.htier').forEach(function (t) {
      if (t.classList.contains('uv')) return; var key = t.getAttribute('data-tier-go') || 'other'; t.classList.add('uv'); paint(t, key);
      var a = document.createElement('span'); a.className = 'uv-art'; a.setAttribute('aria-hidden', 'true'); a.innerHTML = emblem(key); t.insertBefore(a, t.firstChild);
    });
    var on = $('.hslide.on') || $('.hslide'); if (on && !$('#s-home').hidden) world(on.getAttribute('data-uv') || 'other');
  }
  function followHero() {
    var sl = $('#hslides'); if (!sl) return;
    new MutationObserver(function () { var on = $('.hslide.on'); if (on && !$('#s-home').hidden) world(on.getAttribute('data-uv') || 'other'); }).observe(sl, { attributes: true, subtree: true, attributeFilter: ['class'] });
    var hero = $('#hero'); if (!hero || !fine || reduce) return;
    hero.addEventListener('pointermove', function (e) {
      var r = hero.getBoundingClientRect(); hero.style.setProperty('--hx', (((e.clientX - r.left) / r.width - .5) * 2).toFixed(3)); hero.style.setProperty('--hy', (((e.clientY - r.top) / r.height - .5) * 2).toFixed(3));
    });
  }

  /* ---------- library covers ---------- */
  function dressLib() {
    $$('#lib-list > li').forEach(function (li) {
      if (li.classList.contains('uv')) return; li.classList.add('uv');
      var sm = li.querySelector('small'), key = keyOf(sm ? sm.textContent : ''); paint(li, key);
      var c = document.createElement('div'); c.className = 'uv-spine'; c.setAttribute('aria-hidden', 'true'); c.innerHTML = emblem(key); li.insertBefore(c, li.firstChild);
    });
  }

  /* ---------- reader: poster cover, progress bar, reveal ---------- */
  var prog;
  function dressCover() {
    var cv = $('#cover'); if (!cv || cv.querySelector('.uv-poster')) return;
    var key = currentKey() || keyOf(($('#story-meta') || {}).textContent) || 'other'; var sm = ($('#story-meta') || {}).textContent || '';
    var k2 = keyOf(sm); if (k2 !== 'other') key = k2;
    cv.classList.add('uv-cv'); paint(cv, key); world(key);
    $$(':scope > *', cv).forEach(function (n) { n.hidden = true; });
    var p = document.createElement('div'); p.className = 'uv-poster'; p.innerHTML = '<span class="uv-art">' + emblem(key) + '</span><i class="uv-sheen"></i>'; cv.appendChild(p);
  }
  var io;
  function reveal() {
    var body = $('#story-body'); if (!body) return;
    if (!io && 'IntersectionObserver' in window && !reduce) io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('uv-in'); io.unobserve(e.target); } }); }, { rootMargin: '0px 0px -8% 0px' });
    $$('p, h2', body).forEach(function (p) { if (p.classList.contains('uv-r')) return; p.classList.add('uv-r'); if (io) io.observe(p); else p.classList.add('uv-in'); });
  }
  function progress() {
    prog = document.createElement('div'); prog.id = 'uv-prog'; prog.innerHTML = '<i></i>'; document.body.appendChild(prog);
    var bar = prog.firstChild, tick = 0;
    function upd() { tick = 0; var s = $('#s-story'); if (!s || s.hidden) { prog.classList.remove('on'); return; } var h = document.documentElement.scrollHeight - innerHeight; bar.style.transform = 'scaleX(' + (h > 0 ? Math.min(1, scrollY / h) : 0).toFixed(3) + ')'; prog.classList.add('on'); }
    addEventListener('scroll', function () { if (!tick) tick = requestAnimationFrame(upd); }, { passive: true }); addEventListener('resize', upd); setInterval(upd, 600);
  }

  /* ---------- loading portal ---------- */
  function dressLoading() {
    var l = $('#s-loading'); if (!l || l.querySelector('.uv-portal')) return;
    var p = document.createElement('div'); p.className = 'uv-portal'; p.setAttribute('aria-hidden', 'true');
    p.innerHTML = '<i class="r r1"></i><i class="r r2"></i><i class="r r3"></i><span class="uv-art"></span><i class="orb o1"></i><i class="orb o2"></i><i class="orb o3"></i>'; l.insertBefore(p, l.firstChild);
    new MutationObserver(function () { if (l.hidden) return; var key = currentKey() || 'other'; var a = $('.uv-art', p); a.innerHTML = emblem(key); world(key); }).observe(l, { attributes: true, attributeFilter: ['hidden'] });
  }

  /* ---------- screen changes ---------- */
  function onScreen() {
    var vis = $$('main > .screen').filter(function (s) { return !s.hidden; })[0]; var id = vis ? vis.id : ''; root.setAttribute('data-screen', id.replace('s-', ''));
    if (id === 's-story') { dressCover(); reveal(); }
    if (id === 's-genre' || id === 's-age' || id === 's-chars' || id === 's-length') { var k = currentKey(); if (id === 's-chars' || id === 's-length') world(k || 'other'); else if (id === 's-age') world('other'); }
    if (id === 's-lib' || id === 's-wall' || id === 's-post' || id === 's-premium') world('other');
    if (id === 's-home') dressHome();
  }

  function init() {
    root.classList.add('uv-on'); new MutationObserver(function () { if (root.classList.contains('ss-scene-on')) root.classList.remove('ss-scene-on'); }).observe(root, { attributes: true, attributeFilter: ['class'] }); root.classList.remove('ss-scene-on');
    buildBg(); world('other'); progress(); dressLoading();
    watch('#age-grid', dressGrids); watch('#genre-grid', dressGrids); watch('#lib-list', dressLib); watch('#moods', dressHome);
    pointerLight($('#age-grid')); pointerLight($('#genre-grid')); dressHome(); followHero();
    var cv = $('#cover'); if (cv) new MutationObserver(function () { setTimeout(dressCover, 20); }).observe(cv, { childList: true });
    var sb = $('#story-body'); if (sb) new MutationObserver(function () { setTimeout(function () { dressCover(); reveal(); }, 20); }).observe(sb, { childList: true });
    $$('main > .screen').forEach(function (s) { new MutationObserver(onScreen).observe(s, { attributes: true, attributeFilter: ['hidden'] }); });
    onScreen();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
