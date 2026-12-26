/* rx: prescription page — builds a WhatsApp message, optional photo share. No network, no storage. */
(function () {
  var WA = '201125750922';
  var form = document.getElementById('rxForm');
  if (!form) return;
  var isEN = document.documentElement.lang === 'en';
  var meds = document.getElementById('rxMeds');
  var note = document.getElementById('rxNote');
  var err = document.getElementById('rxErr');
  var fb = document.getElementById('rxFallback');
  var branchInput = document.getElementById('rxBranch');
  var chipsBox = document.getElementById('rxChips');
  var fileInput = document.getElementById('rxPhoto');
  var photoField = document.getElementById('rxPhotoField');
  var prev = document.getElementById('rxPrev');
  var prevImg = document.getElementById('rxPrevImg');
  var clearBtn = document.getElementById('rxPhotoClear');
  var picked = null;

  function t(ar, en) { return isEN ? en : ar; }

  function counter(el, out, max) {
    if (!el || !out) return;
    var upd = function () { out.textContent = el.value.length + ' / ' + max; };
    el.addEventListener('input', upd); upd();
  }
  counter(meds, document.getElementById('rxMedsCount'), 600);
  counter(note, document.getElementById('rxNoteCount'), 240);

  if (chipsBox) {
    chipsBox.addEventListener('click', function (e) {
      var b = e.target;
      while (b && b !== chipsBox && b.tagName !== 'BUTTON') b = b.parentNode;
      if (!b || b === chipsBox) return;
      var all = chipsBox.getElementsByTagName('button');
      for (var i = 0; i < all.length; i++) {
        all[i].className = 'rx-chip';
        all[i].setAttribute('aria-checked', 'false');
      }
      b.className = 'rx-chip is-on';
      b.setAttribute('aria-checked', 'true');
      if (branchInput) branchInput.value = b.getAttribute('data-branch');
    });
  }

  var prevName = document.getElementById('rxPrevName');
  function showPrev(file) {
    if (!prev || !prevImg) return;
    if (!file) { prev.hidden = true; prevImg.removeAttribute('src'); if (prevName) prevName.textContent = ''; prevImg.style.display = ''; return; }
    var isPdf = /pdf/i.test(file.type || '') || /\.pdf$/i.test(file.name || '');
    if (isPdf) {
      prevImg.removeAttribute('src'); prevImg.style.display = 'none';
      if (prevName) prevName.textContent = file.name || 'ملف PDF';
      prev.hidden = false; return;
    }
    prevImg.style.display = '';
    if (prevName) prevName.textContent = '';
    try { prevImg.src = URL.createObjectURL(file); } catch (e) { return; }
    prev.hidden = false;
  }

  function compress(file, done) {
    if (!file || file.size <= 2097152) { done(file); return; }
    try {
      var fr = new FileReader();
      fr.onload = function () {
        var img = new Image();
        img.onload = function () {
          var max = 1400, w = img.width, h = img.height;
          if (w > max || h > max) {
            var r = Math.min(max / w, max / h);
            w = Math.round(w * r); h = Math.round(h * r);
          }
          var c = document.createElement('canvas');
          c.width = w; c.height = h;
          c.getContext('2d').drawImage(img, 0, 0, w, h);
          if (c.toBlob) {
            c.toBlob(function (b) { done(b || file); }, 'image/jpeg', 0.82);
          } else { done(file); }
        };
        img.onerror = function () { done(file); };
        img.src = fr.result;
      };
      fr.onerror = function () { done(file); };
      fr.readAsDataURL(file);
    } catch (e) { done(file); }
  }

  if (!(window.File && window.FileReader && window.URL && window.URL.createObjectURL && fileInput)) {
    if (photoField) photoField.style.display = 'none';
  } else {
    fileInput.addEventListener('change', function () {
      var f = fileInput.files && fileInput.files[0];
      if (!f) { picked = null; showPrev(null); return; }
      compress(f, function (out) { picked = out; showPrev(out); });
    });
    if (clearBtn) {
      clearBtn.addEventListener('click', function () {
        picked = null; fileInput.value = ''; showPrev(null);
      });
    }
  }

  function build() {
    var lines = (meds.value || '').split(/\r?\n/), out = [];
    for (var i = 0; i < lines.length; i++) {
      var s = lines[i].replace(/^\s+|\s+$/g, '');
      if (s) out.push('- ' + s);
    }
    if (!out.length) return '';
    var msg = t('مرحبًا، عندي روشتة أود تجهيزها.\n\n(رسالة تجريبية — نسخة عرض، ولا يتم إرسال أي طلب حقيقي.)\n\nالأدوية:\n', 'Hello, I would like to prepare a prescription.\n\n(Demo message — sample build, no real order is placed.)\n\nMedicines:\n');
    msg += out.join('\n');
    var n = (note.value || '').replace(/^\s+|\s+$/g, '');
    if (n) msg += t('\n\nملاحظة: ', '\n\nNote: ') + n;
    if (branchInput && branchInput.value) msg += t('\n\nالفرع: ', '\n\nBranch: ') + branchInput.value;
    return msg;
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    var msg = build();
    if (!msg) {
      if (err) { err.className = 'rx-err on'; }
      if (meds) meds.focus();
      return;
    }
    if (err) err.className = 'rx-err';
    var url = 'https://wa.me/' + WA + '?text=' + encodeURIComponent(msg);
    var share = null;
    if (picked && window.navigator && navigator.canShare) {
      try {
        var f = new File([picked], 'prescription.jpg', { type: picked.type || 'image/jpeg' });
        if (navigator.canShare({ files: [f] })) share = f;
      } catch (x) { share = null; }
    }
    if (share) {
      navigator.share({ files: [share], text: msg }).then(function () {
        var ok2 = document.getElementById('rxOk'); if (ok2) ok2.hidden = false;
      }).catch(function () {
        window.open(url, '_blank');
        if (fb) fb.hidden = false;
        var ok3 = document.getElementById('rxOk'); if (ok3) ok3.hidden = false;
      });
      return;
    }
    window.open(url, '_blank');
    if (picked && fb) fb.hidden = false;
    var ok = document.getElementById('rxOk'); if (ok) { ok.hidden = false; try { ok.scrollIntoView({ block: 'center', behavior: 'smooth' }); } catch (e2) {} }
  });

  /* entrance motion */
  var steps = document.querySelectorAll('.rx-step');
  if (!window.IntersectionObserver) {
    for (var k = 0; k < steps.length; k++) steps[k].className += ' rx-in';
  } else {
    var io = new IntersectionObserver(function (entries) {
      for (var j = 0; j < entries.length; j++) {
        if (entries[j].isIntersecting) {
          var el = entries[j].target;
          (function (node, idx) {
            setTimeout(function () { node.className += ' rx-in'; }, idx * 70);
          })(el, parseInt(el.getAttribute('data-i'), 10) || 0);
          io.unobserve(el);
        }
      }
    }, { threshold: 0.25 });
    for (var m = 0; m < steps.length; m++) {
      
      steps[m].setAttribute('data-i', m);
      io.observe(steps[m]);
    }
  }
})();
