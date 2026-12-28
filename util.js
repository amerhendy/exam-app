/* util.js — shared helpers (no modules, no network) */
var EX = window.EX || (window.EX = {});

(function () {
  'use strict';

  var U = EX.util = {};

  U.esc = function (v) {
    if (v === null || v === undefined) return '';
    return String(v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  U.uid = function (prefix) {
    return (prefix || 'id') + '-' + Date.now().toString(36) + '-' +
      Math.random().toString(36).slice(2, 8);
  };

  U.nowISO = function () { return new Date().toISOString(); };

  var AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';

  // Latin digits -> Arabic-Indic digits for every number the user reads.
  U.num = function (v) {
    if (v === null || v === undefined) return '';
    return String(v).replace(/[0-9]/g, function (d) { return AR_DIGITS.charAt(Number(d)); });
  };

  var AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو',
    'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];

  function pad2(n) { return (n < 10 ? '0' : '') + n; }

  U.fmtDate = function (iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return U.num(d.getDate()) + ' ' + AR_MONTHS[d.getMonth()] + ' ' + U.num(d.getFullYear());
  };

  U.fmtTime = function (iso) {
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    var h = d.getHours(), m = pad2(d.getMinutes());
    var suffix = h < 12 ? 'ص' : 'م';
    var h12 = h % 12; if (h12 === 0) h12 = 12;
    return U.num(h12) + ':' + U.num(m) + ' ' + suffix;
  };

  U.fmtDateTime = function (iso) { return U.fmtDate(iso) + ' — ' + U.fmtTime(iso); };

  U.fmtDuration = function (sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    if (m >= 60) {
      var h = Math.floor(m / 60), rm = m % 60;
      return U.num(h) + ' س ' + U.num(rm) + ' د';
    }
    if (m === 0) return U.num(s) + ' ث';
    return U.num(m) + ' د ' + (s ? U.num(s) + ' ث' : '');
  };

  U.clock = function (sec) {
    sec = Math.max(0, Math.round(sec || 0));
    var m = Math.floor(sec / 60), s = sec % 60;
    return U.num(pad2(m) + ':' + pad2(s));
  };

  // Arabic-aware normalisation for short-answer comparison and duplicate detection.
  U.normalize = function (s) {
    if (!s) return '';
    var t = String(s);
    t = t.replace(/[\u064B-\u0652\u0670\u0640\u06D6-\u06ED]/g, ''); // tashkeel + tatweel
    t = t.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
    t = t.replace(/ة/g, 'ه');
    t = t.replace(/[٠-٩]/g, function (d) { return String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)); });
    t = t.replace(/[^\w\u0600-\u06FF\s]/g, ' ');
    t = t.replace(/\s+/g, ' ').trim().toLowerCase();
    return t;
  };

  U.hashStr = function (str) {
    var h = 2166136261 >>> 0;
    str = String(str);
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619) >>> 0;
    }
    return h >>> 0;
  };

  U.mulberry32 = function (seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  U.shuffle = function (arr, rng) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  };

  U.toast = function (msg, kind) {
    var t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.className = 'toast' + (kind ? ' toast-' + kind : '');
    t.hidden = false;
    clearTimeout(U._toastTimer);
    U._toastTimer = setTimeout(function () { t.hidden = true; }, 3200);
  };

  var ICONS = {
    gear: 'M12 15.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7Zm8-3.5c0 .6-.1 1.2-.2 1.7l2 1.6-2 3.4-2.4-1a8 8 0 0 1-1.5.9l-.4 2.5h-4l-.4-2.5a8 8 0 0 1-1.5-.9l-2.4 1-2-3.4 2-1.6a8 8 0 0 1 0-3.4l-2-1.6 2-3.4 2.4 1a8 8 0 0 1 1.5-.9L9.5 4h4l.4 2.5a8 8 0 0 1 1.5.9l2.4-1 2 3.4-2 1.6c.1.5.2 1.1.2 1.7Z',
    plus: 'M12 5v14M5 12h14',
    edit: 'M4 20h4l10-10-4-4L4 16v4Zm12-16 4 4',
    trash: 'M4 7h16M9 7V5h6v2m-8 0 1 13h8l1-13',
    download: 'M12 4v11m0 0-4-4m4 4 4-4M5 19h14',
    upload: 'M12 20V9m0 0-4 4m4-4 4 4M5 5h14',
    check: 'M5 13l4 4L19 7',
    close: 'M6 6l12 12M18 6 6 18',
    list: 'M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01',
    clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Zm0-13v5l3 2',
    book: 'M4 5h7a3 3 0 0 1 3 3v11a3 3 0 0 0-3-3H4V5Zm16 0h-4a3 3 0 0 0-3 3v11a3 3 0 0 1 3-3h4V5Z'
  };

  U.icon = function (name, size) {
    var d = ICONS[name] || '';
    var s = size || 20;
    return '<svg class="icon" viewBox="0 0 24 24" width="' + s + '" height="' + s +
      '" aria-hidden="true" focusable="false"><path d="' + d +
      '" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  };

  U.modal = function (html, opts) {
    opts = opts || {};
    var toast = document.getElementById('toast');
    if (toast) toast.hidden = true;
    var root = document.getElementById('modal-root');
    root.innerHTML = '<div class="modal-backdrop" data-modal-backdrop>' +
      '<div class="modal" role="dialog" aria-modal="true">' + html + '</div></div>';
    var backdrop = root.firstChild;
    backdrop.addEventListener('click', function (e) {
      if (e.target === backdrop && !opts.sticky) U.closeModal();
    });
    var focusable = backdrop.querySelector('input,button,select,textarea');
    if (focusable) setTimeout(function () { focusable.focus(); }, 30);
    return backdrop;
  };

  U.closeModal = function () {
    var root = document.getElementById('modal-root');
    if (root) root.innerHTML = '';
  };

  U.confirmAsk = function (o) {
    return new Promise(function (resolve) {
      U.modal(
        '<h2 class="modal-title">' + U.esc(o.title || 'تأكيد') + '</h2>' +
        (o.body ? '<p class="modal-body">' + U.esc(o.body) + '</p>' : '') +
        '<div class="modal-actions">' +
        '<button type="button" class="btn btn-ghost" data-no>' + U.esc(o.cancel || 'إلغاء') + '</button>' +
        '<button type="button" class="btn ' + (o.danger ? 'btn-danger' : 'btn-primary') + '" data-yes>' +
        U.esc(o.ok || 'تأكيد') + '</button></div>',
        { sticky: true }
      );
      var root = document.getElementById('modal-root');
      root.querySelector('[data-no]').onclick = function () { U.closeModal(); resolve(false); };
      root.querySelector('[data-yes]').onclick = function () { U.closeModal(); resolve(true); };
    });
  };
})();
