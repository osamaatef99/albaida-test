/* v90: light motion for home banners (transforms and opacity only; paused off-screen) */
(function(){
  var list=document.querySelectorAll('.hm-banner'); if(!list.length) return;
  if(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if(!('IntersectionObserver' in window)) return;
  list.forEach(function(b){b.classList.add('hb-anim');});
  var io=new IntersectionObserver(function(es){es.forEach(function(e){
    if(e.isIntersecting){e.target.classList.add('in','vis');}else{e.target.classList.remove('vis');}
  });},{threshold:0.35});
  list.forEach(function(b){io.observe(b);});
})();
