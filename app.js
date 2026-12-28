/* app.js — boot, router, exam session state.
 *
 * CONTENT SCHEMA (data.js — embedded at build time, no fetch):
 * {
 *   "subjects": [{
 *     "name": "اسم المادة", "sourceFile": "lecture.pdf", "pdfUrl": "", "note": "",
 *     "questions": [{
 *       "type": "mcq | tf | short | comp",
 *       "text": "نص السؤال",
 *       "options": ["أ", "ب"],          // mcq + comp only
 *       "correctIndex": 0,               // mcq + comp only
 *       "correctText": "ب",              // tf: صح/خطأ — short: الإجابة النموذجية
 *       "acceptedAnswers": ["ب"],        // short only
 *       "explanation": "التفسير",
 *       "difficulty": "easy | medium | hard",
 *       "skill": "recall | understand | apply | infer",
 *       "sourcePage": "12"
 *     }]
 *   }]
 * }
 *
 * IndexedDB "examdb" v1 stores (localStorage fallback when IndexedDB is blocked):
 *   subjects(id, name, sourceFile, pdfUrl, note, createdAt)
 *   questions(id, subjectId, type, text, options[], correctIndex, correctText,
 *             acceptedAnswers[], explanation, difficulty, skill, sourcePage, createdAt)
 *   exams(id, subjectId, createdAt, questionIds[], orderSeed, minutes)
 *   results(id, examId, subjectId, startedAt, finishedAt, score, total, percent, answers[])
 *   settings(key, value)
 */
/* app.js — boot, router, exam session state */
(function () {
  'use strict';

  var U = EX.util;
  var SESSION_KEY = 'exam.active.v1';

  var state = EX.state = {
    route: null,
    session: null,      // live exam session (see beginExam)
    settings: {},
    dbMode: 'idb'
  };

  // ---------- header ----------
  EX.setHeader = function (title, opts) {
    opts = opts || {};
    var top = document.getElementById('topbar');
    var back = document.getElementById('btn-back');
    document.getElementById('topbar-title').textContent = title || '';
    back.hidden = !opts.back;
    back.onclick = function () {
      if (opts.onBack) opts.onBack();
      else EX.go('home');
    };
    document.getElementById('topbar-actions').innerHTML = opts.actions || '';
    top.hidden = false;
  };

  // ---------- grades ----------
  // The three grades the home page links to, in the user's order.
  EX.GRADES = [
    { id: 'prep1', label: 'امتحانات أولى إعدادي' },
    { id: 'g5', label: 'امتحانات خامسة ابتدائي' },
    { id: 'g2', label: 'امتحانات تانية ابتدائي' }
  ];
  EX.GRADE_LABEL = {
    prep1: 'أولى إعدادي', g5: 'خامسة ابتدائي', g2: 'تانية ابتدائي',
    g4: 'رابعة ابتدائي', prep2: 'تانية إعدادي'
  };
  EX.gradeLabel = function (id) { return EX.GRADE_LABEL[id] || 'مواد أخرى'; };

  // ---------- router (hash based: every screen has its own address) ----------
  // #/                    -> home (three grade cards)
  // #/grade/<grade>       -> that grade's subject links
  // #/all                 -> every subject
  // #/subject/<id>        -> exam setup for one subject
  // #/subject/<id>/bank   -> question bank review
  // #/subject/<id>/history-> that subject's results
  // #/history             -> full history
  // #/exam                -> live exam session
  // #/result/<id>         -> one result
  EX.hashFor = function (name, params) {
    params = params || {};
    var enc = encodeURIComponent;
    switch (name) {
      case 'grade': return '#/grade/' + enc(params.grade || '');
      case 'all': return '#/all';
      case 'subject': return '#/subject/' + enc(params.subjectId || '');
      case 'bank': return '#/subject/' + enc(params.subjectId || '') + '/bank';
      case 'history':
        return params.subjectId ? '#/subject/' + enc(params.subjectId) + '/history' : '#/history';
      case 'exam': return '#/exam';
      case 'result': return '#/result/' + enc(params.resultId || '');
      default: return '#/';
    }
  };

  EX.parseHash = function (hash) {
    var h = String(hash || '').replace(/^#/, '');
    if (!h || h === '/') return { name: 'home', params: {} };
    var parts = h.split('/').filter(Boolean).map(function (p) {
      try { return decodeURIComponent(p); } catch (e) { return p; }
    });
    if (parts[0] === 'grade') return { name: 'grade', params: { grade: parts[1] || '' } };
    if (parts[0] === 'all') return { name: 'all', params: {} };
    if (parts[0] === 'history') return { name: 'history', params: {} };
    if (parts[0] === 'exam') return { name: 'exam', params: {} };
    if (parts[0] === 'result') return { name: 'result', params: { resultId: parts[1] || '' } };
    if (parts[0] === 'subject') {
      var id = parts[1] || '';
      var tail = parts[2] || '';
      if (tail === 'bank') return { name: 'bank', params: { subjectId: id } };
      if (tail === 'history') return { name: 'history', params: { subjectId: id } };
      return { name: 'subject', params: { subjectId: id } };
    }
    return { name: 'home', params: {} };
  };

  EX.render = function (route) {
    var name = route.name;
    var params = route.params || {};
    if (!EX.screens[name]) { name = 'home'; params = {}; }
    var scr = EX.screens[name];
    if (state.route && state.route.name === 'exam' && name !== 'exam' &&
        EX.screens.exam && EX.screens.exam.leave) {
      EX.screens.exam.leave();
    }
    state.route = { name: name, params: params };
    var root = document.getElementById('app');
    root.innerHTML = '<div class="loading"><span class="spinner"></span>جارٍ التحميل…</div>';
    try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
    Promise.resolve()
      .then(function () { return scr.mount(params, root); })
      .catch(function () {
        EX.setHeader(scr.title || 'خطأ', { back: name !== 'home' });
        root.innerHTML = '<section class="card empty"><h2>تعذر فتح الشاشة</h2>' +
          '<p class="muted">حصل خطأ غير متوقع. جرّب الرجوع ثم المحاولة مرة أخرى.</p>' +
          '<button class="btn btn-primary" type="button" data-retry>إعادة المحاولة</button></section>';
        var b = root.querySelector('[data-retry]');
        if (b) b.onclick = function () { EX.render(route); };
      });
  };

  // Navigate: writes the address, then lets hashchange paint the screen.
  EX.go = function (name, params) {
    var h = EX.hashFor(name, params || {});
    if (location.hash === h) { EX.render(EX.parseHash(h)); return; }
    try { location.hash = h; } catch (e) { EX.render({ name: name, params: params || {} }); }
  };

  // Same as go, but replaces the current entry so "back" skips the screen left behind.
  EX.goReplace = function (name, params) {
    var h = EX.hashFor(name, params || {});
    var route = { name: name, params: params || {} };
    try { history.replaceState(null, '', h); } catch (e) { /* ignore */ }
    EX.render(route);
  };

  window.addEventListener('hashchange', function () {
    EX.render(EX.parseHash(location.hash));
  });

  // ---------- exam session ----------
  EX.sessionStore = {
    read: function () {
      try {
        var raw = localStorage.getItem(SESSION_KEY);
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    },
    write: function (data) {
      try { localStorage.setItem(SESSION_KEY, JSON.stringify(data)); } catch (e) { /* ignore */ }
    },
    clear: function () {
      try { localStorage.removeItem(SESSION_KEY); } catch (e) { /* ignore */ }
    }
  };

  EX.saveSession = function () {
    var s = state.session;
    if (!s || s.finished) return;
    EX.sessionStore.write({
      examId: s.exam.id,
      subjectId: s.exam.subjectId,
      answers: s.answers,
      index: s.index,
      startedAt: s.startedAt,
      deadline: s.deadline || null,
      savedAt: U.nowISO()
    });
  };

  EX.beginExam = function (exam, subject, items) {
    var deadline = null;
    if (exam.minutes) deadline = Date.now() + exam.minutes * 60000;
    state.session = {
      exam: exam,
      subject: subject,
      items: items,
      answers: {},
      index: 0,
      startedAt: U.nowISO(),
      deadline: deadline,
      finished: false
    };
    EX.saveSession();
    return state.session;
  };

  // Rehydrate a saved session from localStorage. Resolves null when unusable.
  EX.restoreSession = function () {
    var saved = EX.sessionStore.read();
    if (!saved || !saved.examId) return Promise.resolve(null);
    return EX.db.get('exams', saved.examId).then(function (exam) {
      if (!exam) { EX.sessionStore.clear(); return null; }
      return Promise.all([
        EX.db.get('subjects', exam.subjectId),
        EX.db.all('questions')
      ]).then(function (res) {
        var subject = res[0];
        if (!subject) { EX.sessionStore.clear(); return null; }
        var byId = {};
        res[1].forEach(function (q) { byId[q.id] = q; });
        var items = EX.exam.buildItems(exam, byId);
        if (!items.length) { EX.sessionStore.clear(); return null; }
        var deadline = saved.deadline || null;
        if (!exam.minutes) deadline = null;
        state.session = {
          exam: exam,
          subject: subject,
          items: items,
          answers: saved.answers || {},
          index: Math.min(Math.max(0, saved.index || 0), items.length - 1),
          startedAt: saved.startedAt || exam.createdAt,
          deadline: deadline,
          finished: false
        };
        return state.session;
      });
    }).catch(function () {
      EX.sessionStore.clear();
      return null;
    });
  };

  EX.resumeActive = function () {
    return EX.restoreSession().then(function (s) {
      if (!s) { U.toast('لا يوجد امتحان محفوظ', 'warn'); EX.go('home'); return; }
      EX.go('exam');
    });
  };

  // ---------- boot ----------
  function registerSW() {
    if (!('serviceWorker' in navigator)) return;
    if (location.protocol !== 'http:' && location.protocol !== 'https:') return;
    try {
      navigator.serviceWorker.register('sw.js').catch(function () { /* offline cache optional */ });
    } catch (e) { /* ignore */ }
  }

  function boot() {
    EX.db.ready().then(function (mode) {
      state.dbMode = mode;
      return EX.db.installContent().catch(function () { /* no embedded content */ });
    }).then(function () {
      registerSW();
      EX.render(EX.parseHash(location.hash));
    }).catch(function () {
      EX.render(EX.parseHash(location.hash));
    });

    window.addEventListener('pagehide', function () {
      if (state.session && !state.session.finished) EX.saveSession();
    });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden' && state.session && !state.session.finished) {
        EX.saveSession();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
