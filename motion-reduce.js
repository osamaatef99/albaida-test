/* moved out of the page so the CSP can stay strict */
(function(){
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var street = document.getElementById('street');
  var stage = document.getElementById('stage');
  if (!street || !stage) return;
  var ticking = false;
  function apply(){
    ticking = false;
    if (reduce.matches) { stage.style.setProperty('--p', '1'); return; }
    var r = street.getBoundingClientRect();
    var total = r.height - window.innerHeight;
    var p = total > 0 ? (-r.top) / total : 0;
    p = Math.max(0, Math.min(1, p));
    stage.style.setProperty('--p', p.toFixed(4));
  }
  function onScroll(){ if (!ticking) { ticking = true; requestAnimationFrame(apply); } }
  window.addEventListener('scroll', onScroll, {passive:true});
  window.addEventListener('resize', onScroll);
  if (reduce.addEventListener) reduce.addEventListener('change', apply);
  apply();
})();
