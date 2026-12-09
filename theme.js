(function () {
  if ('IntersectionObserver' in window) document.documentElement.className += ' lz';
  try {
    var t = localStorage.getItem('albaida_theme_v2') || localStorage.getItem('albaida_theme');
    if (t === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  } catch (e) {}
})();
