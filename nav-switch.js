/* TEMPORARY preview switch: ?nav=clear turns the bottom bar fully transparent.
   Default (no parameter) keeps the glass bar. Delete this file and its <script>
   tag to remove the switch. */
(function () {
  try {
    if (/[?&]nav=clear\b/.test(location.search)) document.documentElement.classList.add('nav-clear');
  } catch (e) {}
})();
