(function () {
  if ('IntersectionObserver' in window) document.documentElement.className += ' lz';
  try {
    /* light is the default for everyone; only a theme the visitor picked themselves is honoured */
    if (localStorage.getItem('albaida_theme_v2') === 'dark') document.documentElement.setAttribute('data-theme', 'dark');
  } catch (e) {}
})();
