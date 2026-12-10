/* prescription page: build a tidy WhatsApp message, never send anything ourselves */
(function () {
  var f = document.getElementById('rxForm');
  if (!f) return;
  var meds = document.getElementById('rxMeds');
  var note = document.getElementById('rxNote');
  var branch = document.getElementById('rxBranch');
  var err = document.getElementById('rxErr');
  var en = (document.documentElement.lang || 'ar').slice(0, 2) === 'en';
  f.addEventListener('submit', function (e) {
    e.preventDefault();
    var lines = (meds.value || '').split('\n').map(function (s) { return s.trim(); }).filter(Boolean);
    if (!lines.length) {
      if (err) err.classList.add('on');
      meds.focus();
      return;
    }
    if (err) err.classList.remove('on');
    var msg = en
      ? 'Hello, I have a prescription I would like prepared at ' + branch.value + ':\n\n' +
        lines.map(function (l, i) { return (i + 1) + '. ' + l; }).join('\n') +
        (note.value.trim() ? '\n\nNote for the pharmacist: ' + note.value.trim() : '') +
        '\n\n(from the Al-Baida website)'
      : 'مرحبًا، عندي روشتة أود تجهيزها من ' + branch.value + ':\n\n' +
        lines.map(function (l, i) { return (i + 1) + '. ' + l; }).join('\n') +
        (note.value.trim() ? '\n\nملاحظة للصيدلي: ' + note.value.trim() : '') +
        '\n\n(من موقع صيدلية البيداء)';
    window.open('https://wa.me/966559222161?text=' + encodeURIComponent(msg), '_blank', 'noopener');
  });
})();
