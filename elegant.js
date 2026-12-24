/* StorySpark elegant skin: marks the page for teens, grown-ups and the home page so elegant.css can style them.
   Little ones and kids keep their bright, playful look. Runs early so there is no flash of the old style. */
(function () {
  var h = document.documentElement;
  function sync() { var t = h.getAttribute('data-tier'); h.classList.toggle('ss-el', t !== 'tiny' && t !== 'kids'); }
  sync(); new MutationObserver(sync).observe(h, { attributes: true, attributeFilter: ['data-tier'] });
})();
