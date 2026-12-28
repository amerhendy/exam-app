/* screens.js — home, subject, bank review, exam, result, history */
EX.screens = {};

(function () {
  'use strict';

  var U = EX.util;
  var E = EX.exam;

  function typeBadge(t) {
    return '<span class="badge badge-' + U.esc(t) + '">' + U.esc(E.TYPE_LABEL[t] || t) + '</span>';
  }

  function byNewest(field) {
    return function (a, b) { return String(b[field] || '').localeCompare(String(a[field] || '')); };
  }

  function loadAll() {
    return Promise.all([
      EX.db.all('subjects'),
      EX.db.all('questions'),
      EX.db.all('results'),
      EX.db.all('exams')
    ]).then(function (r) {
      return {
        subjects: r[0].sort(function (a, b) {
          var d = (a.order || 0) - (b.order || 0);
          return d !== 0 ? d : byNewest('createdAt')(a, b);
        }),
        questions: r[1],
        results: r[2].sort(byNewest('finishedAt')),
        exams: r[3].sort(byNewest('createdAt'))
      };
    });
  }

  function loadSubject(subjectId) {
    return loadAll().then(function (all) {
      var subject = null;
      all.subjects.forEach(function (s) { if (s.id === subjectId) subject = s; });
      if (!subject) return null;
      return {
        subject: subject,
        questions: all.questions.filter(function (q) { return q.subjectId === subjectId; }),
        results: all.results.filter(function (r) { return r.subjectId === subjectId; }),
        exams: all.exams.filter(function (e) { return e.subjectId === subjectId; })
      };
    });
  }

  function countByType(questions) {
    var counts = { mcq: 0, tf: 0, short: 0, comp: 0 };
    questions.forEach(function (q) { if (counts[q.type] !== undefined) counts[q.type]++; });
    return counts;
  }

  function lastResult(results) {
    return results.length ? results[0] : null;
  }

  function emptyCard(title, body, actions) {
    return '<section class="card empty">' + U.icon('book', 40) +
      '<h2>' + U.esc(title) + '</h2>' +
      '<p class="muted">' + U.esc(body) + '</p>' +
      '<div class="empty-actions">' + (actions || '') + '</div></section>';
  }

  // ---------------- home (landing: three grades) ----------------
  function subjectCounts(all) {
    var byGrade = {};
    all.subjects.forEach(function (sub) {
      var g = sub.grade || '';
      var qs = all.questions.filter(function (q) { return q.subjectId === sub.id; }).length;
      if (!byGrade[g]) byGrade[g] = { subjects: 0, questions: 0 };
      byGrade[g].subjects++;
      byGrade[g].questions += qs;
    });
    return byGrade;
  }

  EX.screens.home = {
    title: 'الامتحانات',
    mount: function (params, root) {
      EX.setHeader('الامتحانات', { back: false });

      return loadAll().then(function (all) {
        var counts = subjectCounts(all);
        var saved = EX.sessionStore.read();
        var html = '';

        if (!all.subjects.length) {
          root.innerHTML = emptyCard(
            'لا توجد مواد بعد',
            'لم يُثبَّت محتوى التطبيق على هذا الجهاز بعد. أعد تحميل المحتوى للمحاولة مرة أخرى.',
            '<button class="btn btn-primary" type="button" data-reload>إعادة تحميل المحتوى</button>'
          );
          var reloadBtn = root.querySelector('[data-reload]');
          if (reloadBtn) reloadBtn.onclick = function () {
            reloadBtn.disabled = true;
            EX.db.installContent(true).then(function (c) {
              U.toast('تم تحميل ' + U.num(c.subjects) + ' مادة و' + U.num(c.questions) + ' سؤالًا', 'ok');
              EX.go('home');
            }).catch(function () {
              reloadBtn.disabled = false;
              U.toast('لا يوجد محتوى مضمّن في التطبيق', 'bad');
            });
          };
          return;
        }

        if (saved) {
          html += '<section class="banner">' +
            '<div class="banner-text"><strong>لديك امتحان لم يكتمل</strong>' +
            '<span class="muted">آخر حفظ: ' + U.esc(U.fmtDateTime(saved.savedAt)) + '</span></div>' +
            '<div class="banner-actions">' +
            '<button class="btn btn-primary btn-sm" type="button" data-resume>متابعة</button>' +
            '<button class="btn btn-ghost btn-sm" type="button" data-discard>تجاهل</button>' +
            '</div></section>';
        }

        html += '<div class="section-head"><h2>اختر الصف</h2></div>';
        html += '<div class="grade-list">';
        EX.GRADES.forEach(function (g) {
          var c = counts[g.id] || { subjects: 0, questions: 0 };
          html += '<a class="card grade-card" href="' + U.esc(EX.hashFor('grade', { grade: g.id })) + '">' +
            '<span class="grade-name">' + U.esc(g.label) + '</span>' +
            '<span class="grade-meta muted">' + U.num(c.subjects) + ' مواد، ' + U.num(c.questions) + ' سؤالًا</span>' +
            '</a>';
        });
        html += '</div>';
        html += '<div class="home-foot"><a class="quiet-link" href="' + U.esc(EX.hashFor('all', {})) + '">كل المواد</a></div>';

        root.innerHTML = html;

        var resumeBtn = root.querySelector('[data-resume]');
        if (resumeBtn) resumeBtn.onclick = function () { EX.resumeActive(); };
        var discardBtn = root.querySelector('[data-discard]');
        if (discardBtn) discardBtn.onclick = function () {
          U.confirmAsk({ title: 'تجاهل الامتحان المحفوظ؟', body: 'سيتم حذف التقدم المحفوظ في هذا الامتحان.', ok: 'حذف', danger: true })
            .then(function (yes) {
              if (!yes) return;
              EX.sessionStore.clear();
              EX.state.session = null;
              EX.go('home');
            });
        };
      });
    }
  };

  // ---------------- one grade: a page of subject links ----------------
  function subjectLink(sub, all) {
    var n = all.questions.filter(function (q) { return q.subjectId === sub.id; }).length;
    return '<a class="card subject-card" href="' + U.esc(EX.hashFor('subject', { subjectId: sub.id })) + '">' +
      '<span class="subject-name">' + U.esc(sub.name) + '</span>' +
      '<span class="subject-meta"><span class="pill">' + U.num(n) + ' سؤالًا</span></span></a>';
  }

  EX.screens.grade = {
    title: 'الصف',
    mount: function (params, root) {
      var grade = params.grade || '';
      return loadAll().then(function (all) {
        var subs = all.subjects.filter(function (s) { return (s.grade || '') === grade; });
        var label = 'امتحانات ' + EX.gradeLabel(grade);
        EX.setHeader(label, { back: true, onBack: function () { EX.go('home'); } });

        if (!subs.length) {
          root.innerHTML = emptyCard('لا توجد مواد لهذا الصف',
            'لم تُثبَّت مواد هذا الصف على الجهاز. ارجع للرئيسية واختر صفًا آخر.',
            '<a class="btn btn-primary" href="' + U.esc(EX.hashFor('home', {})) + '">الرئيسية</a>');
          return;
        }
        root.innerHTML = '<div class="card-list">' +
          subs.map(function (s) { return subjectLink(s, all); }).join('') + '</div>';
      });
    }
  };

  // ---------------- every subject, grouped by grade ----------------
  EX.screens.all = {
    title: 'كل المواد',
    mount: function (params, root) {
      return loadAll().then(function (all) {
        EX.setHeader('كل المواد', { back: true, onBack: function () { EX.go('home'); } });
        if (!all.subjects.length) {
          root.innerHTML = emptyCard('لا توجد مواد', 'لم يُثبَّت محتوى التطبيق على هذا الجهاز بعد.', '');
          return;
        }
        var order = ['prep1', 'g5', 'g4', 'g2', 'prep2'];
        var groups = {};
        all.subjects.forEach(function (s) {
          var g = s.grade || '';
          if (order.indexOf(g) < 0) order.push(g);
          (groups[g] = groups[g] || []).push(s);
        });
        var html = '';
        order.forEach(function (g) {
          if (!groups[g]) return;
          html += '<div class="section-head"><h2>' + U.esc(EX.gradeLabel(g)) + '</h2>' +
            '<a class="muted small" href="' + U.esc(EX.hashFor('grade', { grade: g })) + '">فتح الصف</a></div>';
          html += '<div class="card-list">' +
            groups[g].map(function (s) { return subjectLink(s, all); }).join('') + '</div>';
        });
        root.innerHTML = html;
      });
    }
  };

  // ---------------- subject ----------------
  EX.screens.subject = {
    title: 'المادة',
    mount: function (params, root) {
      return loadSubject(params.subjectId).then(function (data) {
        if (!data) {
          EX.setHeader('مادة غير موجودة', { back: true });
          root.innerHTML = emptyCard('المادة غير موجودة', 'ربما تم حذفها من لوحة الإدارة.',
            '<a class="btn btn-primary" href="' + U.esc(EX.hashFor('home', {})) + '">العودة للرئيسية</a>');
          return;
        }
        var s = data.subject;
        var qs = data.questions;
        var counts = countByType(qs);
        EX.setHeader(s.name, {
          back: true,
          onBack: function () {
            if (s.grade) EX.go('grade', { grade: s.grade });
            else EX.go('all');
          }
        });

        var html = '';
        html += '<section class="card">' +
          '<div class="subject-head">' +
          '<h2>' + U.esc(s.name) + '</h2>' +
          '<span class="pill">' + U.num(qs.length) + ' سؤالًا في البنك</span>' +
          '</div>' +
          (s.note ? '<p class="muted">' + U.esc(s.note) + '</p>' : '') +
          '<div class="type-counts">' +
          E.TYPES.map(function (t) {
            return '<span class="type-count">' + typeBadge(t) + '<b>' + U.num(counts[t]) + '</b></span>';
          }).join('') +
          '</div>' +
          (s.pdfUrl ? '<a class="link-row" href="' + U.esc(s.pdfUrl) + '" target="_blank" rel="noopener">' +
            U.icon('book', 18) + ' ملف المصدر' + (s.sourceFile ? ': <bdi>' + U.esc(s.sourceFile) + '</bdi>' : '') + '</a>'
            : (s.sourceFile ? '<p class="muted small">ملف المصدر: <bdi>' + U.esc(s.sourceFile) + '</bdi></p>' : '')) +
          '</section>';

        if (!qs.length) {
          html += emptyCard('لا توجد أسئلة في هذه المادة',
            'ملف بيانات هذه المادة فارغ. أضف أسئلتها في data.js ثم أعد بناء التطبيق.', '');
        } else {
          html += '<section class="card">' +
            '<h3 class="card-title">إعداد الامتحان</h3>' +

            '<div class="field"><span class="field-label">عدد الأسئلة</span>' +
            '<div class="chips" data-count>' +
            [10, 20, 30].map(function (n) {
              return '<button class="chip" type="button" data-n="' + n + '">' + U.num(n) + '</button>';
            }).join('') +
            '<button class="chip" type="button" data-n="all">الكل (' + U.num(qs.length) + ')</button>' +
            '</div></div>' +

            '<div class="field"><span class="field-label">المدة</span>' +
            '<div class="chips" data-time>' +
            '<button class="chip" type="button" data-m="">بدون وقت</button>' +
            [10, 20, 30, 45].map(function (m) {
              return '<button class="chip" type="button" data-m="' + m + '">' + U.num(m) + ' د</button>';
            }).join('') +
            '<button class="chip" type="button" data-m="custom">مخصص</button>' +
            '</div>' +
            '<div class="custom-min" data-custom hidden>' +
            '<input type="number" inputmode="numeric" min="1" max="240" value="15" aria-label="مدة مخصصة بالدقائق" />' +
            '<span class="muted small">دقيقة</span></div></div>' +

            '<div class="field"><span class="field-label">أنواع الأسئلة</span>' +
            '<div class="checks">' +
            E.TYPES.map(function (t) {
              var dis = counts[t] ? '' : ' disabled';
              return '<label class="check' + (counts[t] ? '' : ' is-off') + '">' +
                '<input type="checkbox" value="' + t + '" data-type' + (counts[t] ? ' checked' : '') + dis + ' />' +
                '<span>' + U.esc(E.TYPE_LABEL[t]) + '</span>' +
                '<b class="muted small">' + U.num(counts[t]) + '</b></label>';
            }).join('') +
            '</div></div>' +

            '<button class="btn btn-primary btn-block btn-lg" type="button" data-start>ابدأ الامتحان</button>' +
            '<p class="muted small center" data-msg></p>' +
            '</section>';

          html += '<div class="stack">' +
            '<button class="btn btn-ghost btn-block" type="button" data-results>' + U.icon('list', 18) + ' نتائج سابقة</button>' +
            '<button class="btn btn-ghost btn-block" type="button" data-bank>' + U.icon('book', 18) + ' مراجعة البنك</button>' +
            '</div>';
        }

        root.innerHTML = html;

        var choice = { count: Math.min(10, qs.length), minutes: null };
        var countWrap = root.querySelector('[data-count]');
        function paintCount() {
          countWrap.querySelectorAll('.chip').forEach(function (c) {
            var v = c.getAttribute('data-n');
            var active = (v === 'all' && choice.count === qs.length) ||
              (v !== 'all' && Number(v) === choice.count);
            c.classList.toggle('is-active', !!active);
          });
        }
        if (countWrap) {
          countWrap.querySelectorAll('.chip').forEach(function (c) {
            c.onclick = function () {
              var v = c.getAttribute('data-n');
              choice.count = v === 'all' ? qs.length : Number(v);
              paintCount();
            };
          });
          paintCount();
        }

        var timeWrap = root.querySelector('[data-time]');
        var customWrap = root.querySelector('[data-custom]');
        function paintTime() {
          timeWrap.querySelectorAll('.chip').forEach(function (c) {
            var v = c.getAttribute('data-m');
            var active = (v === '' && choice.minutes === null) ||
              (v === 'custom' && choice.minutes !== null && [10, 20, 30, 45].indexOf(choice.minutes) < 0) ||
              (v !== '' && v !== 'custom' && Number(v) === choice.minutes);
            c.classList.toggle('is-active', !!active);
          });
          customWrap.hidden = !(choice.minutes !== null && [10, 20, 30, 45].indexOf(choice.minutes) < 0);
        }
        if (timeWrap) {
          timeWrap.querySelectorAll('.chip').forEach(function (c) {
            c.onclick = function () {
              var v = c.getAttribute('data-m');
              if (v === '') choice.minutes = null;
              else if (v === 'custom') choice.minutes = 15;
              else choice.minutes = Number(v);
              paintTime();
            };
          });
          paintTime();
          var customInput = customWrap.querySelector('input');
          customInput.oninput = function () {
            var n = Math.round(Number(customInput.value));
            choice.minutes = isFinite(n) && n > 0 ? Math.min(240, n) : 1;
          };
        }

        var msg = root.querySelector('[data-msg]');
        var startBtn = root.querySelector('[data-start]');
        if (startBtn) startBtn.onclick = function () {
          var types = [];
          root.querySelectorAll('[data-type]').forEach(function (cb) {
            if (cb.checked) types.push(cb.value);
          });
          if (!types.length) { msg.textContent = 'اختر نوعًا واحدًا على الأقل.'; return; }
          var pool = qs.filter(function (q) { return types.indexOf(q.type) >= 0; });
          if (!pool.length) { msg.textContent = 'لا توجد أسئلة من الأنواع المختارة.'; return; }
          var recent = E.recentIdsFromExams(data.exams.slice(0, 2));
          var exam = E.buildExam(s.id, pool, { count: choice.count, minutes: choice.minutes, recentIds: recent });
          var byId = {};
          pool.forEach(function (q) { byId[q.id] = q; });
          var items = E.buildItems(exam, byId);
          if (!items.length) { msg.textContent = 'تعذر تجهيز الأسئلة.'; return; }
          startBtn.disabled = true;
          EX.db.put('exams', exam).then(function () {
            EX.beginExam(exam, s, items);
            EX.go('exam');
          }).catch(function () {
            startBtn.disabled = false;
            msg.textContent = 'تعذر حفظ الامتحان. جرّب مرة أخرى.';
          });
        };

        var resultsBtn = root.querySelector('[data-results]');
        if (resultsBtn) resultsBtn.onclick = function () { EX.go('history', { subjectId: s.id }); };
        var bankBtn = root.querySelector('[data-bank]');
        if (bankBtn) bankBtn.onclick = function () { EX.go('bank', { subjectId: s.id }); };
      });
    }
  };

  // ---------------- bank review ----------------
  EX.screens.bank = {
    title: 'مراجعة البنك',
    mount: function (params, root) {
      return loadSubject(params.subjectId).then(function (data) {
        if (!data) {
          EX.setHeader('بنك الأسئلة', { back: true });
          root.innerHTML = emptyCard('المادة غير موجودة', 'ربما تم حذفها من لوحة الإدارة.',
            '<button class="btn btn-primary" type="button" data-home>العودة للرئيسية</button>');
          root.querySelector('[data-home]').onclick = function () { EX.go('home'); };
          return;
        }
        var s = data.subject;
        EX.setHeader('بنك: ' + s.name, {
          back: true,
          onBack: function () { EX.go('subject', { subjectId: s.id }); }
        });

        root.innerHTML =
          '<div class="search-row">' +
          '<input type="search" data-q placeholder="ابحث في نص السؤال…" aria-label="بحث" />' +
          '<select data-type-filter aria-label="نوع السؤال">' +
          '<option value="">كل الأنواع</option>' +
          E.TYPES.map(function (t) {
            return '<option value="' + t + '">' + U.esc(E.TYPE_LABEL[t]) + '</option>';
          }).join('') +
          '</select></div>' +
          '<p class="muted small" data-count></p>' +
          '<div class="card-list" data-list></div>';

        var list = root.querySelector('[data-list]');
        var countEl = root.querySelector('[data-count]');
        var search = root.querySelector('[data-q]');
        var typeSel = root.querySelector('[data-type-filter]');

        function paint() {
          var needle = U.normalize(search.value);
          var t = typeSel.value;
          var shown = data.questions.filter(function (q) {
            if (t && q.type !== t) return false;
            if (needle && U.normalize(q.text).indexOf(needle) < 0) return false;
            return true;
          });
          countEl.textContent = U.num(shown.length) + ' من ' + U.num(data.questions.length) + ' سؤالًا';
          if (!shown.length) {
            list.innerHTML = '<section class="card empty"><p class="muted">لا توجد أسئلة مطابقة.</p></section>';
            return;
          }
          list.innerHTML = shown.map(function (q, i) {
            var opts = (q.options || []).map(function (o, k) {
              var correct = (q.type === 'mcq' || q.type === 'comp') && k === q.correctIndex;
              return '<li class="opt' + (correct ? ' is-correct' : '') + '">' +
                (correct ? U.icon('check', 16) : '') + '<span>' + U.esc(o) + '</span></li>';
            }).join('');
            return '<article class="card q-card">' +
              '<div class="q-top"><span class="q-num">' + U.num(i + 1) + '</span>' + typeBadge(q.type) +
              '<span class="badge badge-soft">' + U.esc(E.DIFF_LABEL[q.difficulty] || '') + '</span>' +
              '<span class="badge badge-soft">' + U.esc(E.SKILL_LABEL[q.skill] || '') + '</span>' +
              (q.sourcePage ? '<span class="muted small">ص ' + U.num(q.sourcePage) + '</span>' : '') +
              '</div>' +
              '<p class="q-text">' + U.esc(q.text) + '</p>' +
              (opts ? '<ul class="opt-list">' + opts + '</ul>' : '') +
              (q.type === 'tf' ? '<p class="answer-line">الإجابة: <b>' + U.esc(q.correctText) + '</b></p>' : '') +
              (q.type === 'short'
                ? '<p class="answer-line">الإجابة النموذجية: <b>' + U.esc(q.correctText) + '</b>' +
                  ((q.acceptedAnswers || []).length > 1
                    ? '<span class="muted small"> — بدائل مقبولة: ' + U.esc(q.acceptedAnswers.join(' / ')) + '</span>'
                    : '') + '</p>'
                : '') +
              (q.explanation ? '<p class="expl"><b>التفسير:</b> ' + U.esc(q.explanation) + '</p>' : '') +
              '</article>';
          }).join('');
        }

        search.oninput = paint;
        typeSel.onchange = paint;
        paint();
      });
    }
  };

  // ---------------- exam ----------------
  EX.screens.exam = {
    title: 'الامتحان',
    timerId: null,
    leave: function () {
      if (this.timerId) { clearInterval(this.timerId); this.timerId = null; }
    },
    mount: function (params, root) {
      var self = this;
      var s = EX.state.session;
      if (!s) {
        return EX.restoreSession().then(function (restored) {
          if (!restored) {
            EX.setHeader('الامتحان', { back: true });
            root.innerHTML = emptyCard('لا يوجد امتحان جارٍ',
              'ابدأ امتحانًا جديدًا من صفحة المادة.',
              '<button class="btn btn-primary" type="button" data-home>الرئيسية</button>');
            root.querySelector('[data-home]').onclick = function () { EX.go('home'); };
            return;
          }
          return EX.screens.exam.mount({ retried: true }, root);
        });
      }

      var total = s.items.length;
      var answers = s.answers;
      s.index = Math.min(Math.max(0, s.index || 0), total - 1);

      EX.setHeader(s.subject ? s.subject.name : 'امتحان', {
        back: true,
        onBack: function () {
          U.confirmAsk({
            title: 'الخروج من الامتحان؟',
            body: 'سيتم حفظ تقدمك، ويمكنك متابعة الامتحان من الصفحة الرئيسية.',
            ok: 'خروج', cancel: 'متابعة'
          }).then(function (yes) {
            if (!yes) return;
            EX.saveSession();
            self.leave();
            EX.go('home');
          });
        }
      });

      root.innerHTML =
        '<section class="exam-bar">' +
        '<div class="exam-bar-row">' +
        '<span class="muted small" data-counter></span>' +
        '<span class="timer" data-timer hidden></span>' +
        '</div>' +
        '<div class="progress"><span data-progress></span></div>' +
        '</section>' +
        '<div data-qwrap></div>' +
        '<div class="exam-nav">' +
        '<button class="btn btn-ghost" type="button" data-prev>السابق</button>' +
        '<button class="btn btn-ghost" type="button" data-next>التالي</button>' +
        '</div>' +
        '<button class="btn btn-ghost btn-block" type="button" data-jump-toggle></button>' +
        '<div class="jump-grid" data-jump hidden></div>' +
        '<button class="btn btn-primary btn-block btn-lg" type="button" data-submit>إنهاء الامتحان</button>';

      var els = {
        counter: root.querySelector('[data-counter]'),
        timer: root.querySelector('[data-timer]'),
        progress: root.querySelector('[data-progress]'),
        qwrap: root.querySelector('[data-qwrap]'),
        prev: root.querySelector('[data-prev]'),
        next: root.querySelector('[data-next]'),
        jumpToggle: root.querySelector('[data-jump-toggle]'),
        jump: root.querySelector('[data-jump]'),
        submit: root.querySelector('[data-submit]')
      };

      function hasAnswer(qid) {
        var v = answers[qid];
        return v !== undefined && v !== null && String(v).trim() !== '';
      }

      function answeredCount() {
        return s.items.filter(function (it) { return hasAnswer(it.q.id); }).length;
      }

      function updateMeta() {
        els.counter.textContent = 'سؤال ' + U.num(s.index + 1) + ' من ' + U.num(total);
        var done = answeredCount();
        els.progress.style.width = (total ? Math.round((done * 100) / total) : 0) + '%';
        els.jumpToggle.textContent = 'قائمة الأسئلة (' + U.num(done) + ' من ' + U.num(total) + ')';
        els.jump.querySelectorAll('[data-j]').forEach(function (b) {
          var i = Number(b.getAttribute('data-j'));
          b.classList.toggle('is-answered', hasAnswer(s.items[i].q.id));
          b.classList.toggle('is-current', i === s.index);
        });
        els.prev.disabled = s.index === 0;
        els.next.disabled = s.index === total - 1;
      }

      var LETTERS = 'أبجدهوزحطيكلمنسعفصقرشتثخذضظغ';

      function paintQuestion() {
        var item = s.items[s.index];
        var q = item.q;
        var html = '<article class="card question">' +
          '<div class="q-top"><span class="q-num">' + U.num(s.index + 1) + '</span>' +
          typeBadge(q.type) + '</div>' +
          '<p class="q-text">' + U.esc(q.text) + '</p>';

        if (q.type === 'mcq' || q.type === 'comp') {
          html += '<div class="answers">' + item.options.map(function (o, k) {
            var sel = answers[q.id] === o;
            return '<button class="answer' + (sel ? ' is-selected' : '') + '" type="button" data-opt="' + k +
              '" aria-pressed="' + (sel ? 'true' : 'false') + '">' +
              '<span class="answer-letter">' + LETTERS.charAt(k) + '</span>' +
              '<span class="answer-text">' + U.esc(o) + '</span></button>';
          }).join('') + '</div>';
        } else if (q.type === 'tf') {
          html += '<div class="answers answers-tf">' + ['صح', 'خطأ'].map(function (v) {
            var sel = answers[q.id] === v;
            return '<button class="answer answer-tf' + (sel ? ' is-selected' : '') + '" type="button" data-tf="' + v +
              '" aria-pressed="' + (sel ? 'true' : 'false') + '">' + v + '</button>';
          }).join('') + '</div>';
        } else {
          html += '<div class="short-wrap"><textarea data-short rows="4" placeholder="اكتب إجابتك هنا…" aria-label="إجابة قصيرة">' +
            U.esc(answers[q.id] || '') + '</textarea>' +
            '<p class="muted small">تُصحح الإجابة القصيرة بمقارنة نصية، ويمكنك تعديل التصحيح من شاشة النتيجة.</p></div>';
        }
        html += '</article>';
        els.qwrap.innerHTML = html;

        els.qwrap.querySelectorAll('[data-opt]').forEach(function (b) {
          b.onclick = function () {
            answers[q.id] = item.options[Number(b.getAttribute('data-opt'))];
            EX.saveSession();
            paintQuestion();
            updateMeta();
          };
        });
        els.qwrap.querySelectorAll('[data-tf]').forEach(function (b) {
          b.onclick = function () {
            answers[q.id] = b.getAttribute('data-tf');
            EX.saveSession();
            paintQuestion();
            updateMeta();
          };
        });
        var ta = els.qwrap.querySelector('[data-short]');
        if (ta) {
          ta.oninput = function () {
            answers[q.id] = ta.value;
            EX.saveSession();
            updateMeta();
          };
        }
      }

      function goto(i) {
        if (i < 0 || i >= total) return;
        s.index = i;
        EX.saveSession();
        paintQuestion();
        updateMeta();
        try { window.scrollTo(0, 0); } catch (e) { /* ignore */ }
      }

      function finish(auto) {
        if (s.finished) return;
        s.finished = true;
        self.leave();
        var result = E.makeResult(s.exam, s.items, answers, s.startedAt, U.nowISO());
        EX.db.put('results', result).then(function () {
          EX.sessionStore.clear();
          EX.state.session = null;
          if (auto) U.toast('انتهى الوقت — تم تسليم الامتحان', 'warn');
          EX.goReplace('result', { resultId: result.id });
        }).catch(function () {
          s.finished = false;
          U.toast('تعذر حفظ النتيجة، حاول مرة أخرى', 'bad');
        });
      }

      function askSubmit(auto) {
        if (s.finished) return;
        var missing = total - answeredCount();
        if (!auto && missing > 0) {
          U.confirmAsk({
            title: 'إنهاء الامتحان؟',
            body: 'لديك ' + U.num(missing) + ' سؤالًا بدون إجابة، وستُحسب خاطئة.',
            ok: 'إنهاء', cancel: 'رجوع', danger: true
          }).then(function (yes) { if (yes) finish(false); });
          return;
        }
        finish(auto);
      }

      function tick() {
        if (!s.deadline) { els.timer.hidden = true; return; }
        var left = Math.max(0, Math.round((s.deadline - Date.now()) / 1000));
        els.timer.hidden = false;
        els.timer.textContent = U.clock(left);
        els.timer.classList.toggle('is-danger', left <= 60);
        if (left <= 0) {
          self.leave();
          askSubmit(true);
        }
      }

      els.jump.innerHTML = s.items.map(function (it, i) {
        return '<button class="jump-btn" type="button" data-j="' + i + '">' + U.num(i + 1) + '</button>';
      }).join('');
      els.jump.querySelectorAll('[data-j]').forEach(function (b) {
        b.onclick = function () {
          goto(Number(b.getAttribute('data-j')));
          els.jump.hidden = true;
        };
      });

      els.prev.onclick = function () { goto(s.index - 1); };
      els.next.onclick = function () { goto(s.index + 1); };
      els.jumpToggle.onclick = function () { els.jump.hidden = !els.jump.hidden; };
      els.submit.onclick = function () { askSubmit(false); };

      paintQuestion();
      updateMeta();
      self.leave();
      if (s.deadline) {
        tick();
        self.timerId = setInterval(tick, 1000);
      }
      if (s.deadline && s.deadline - Date.now() <= 0) askSubmit(true);
    }
  };

  // ---------------- result ----------------
  function verdict(percent) {
    if (percent >= 90) return 'ممتاز، أداء متقن.';
    if (percent >= 75) return 'جيد جدًا، نتيجة قوية.';
    if (percent >= 60) return 'جيد، راجع النقاط التي أخطأت فيها.';
    if (percent >= 40) return 'مقبول، تحتاج مراجعة عدد من الأسئلة.';
    return 'تحتاج مراجعة شاملة قبل المحاولة التالية.';
  }

  function timeTaken(res) {
    var a = new Date(res.startedAt).getTime();
    var b = new Date(res.finishedAt).getTime();
    if (!isFinite(a) || !isFinite(b) || b < a) return '—';
    return U.fmtDuration((b - a) / 1000);
  }

  EX.screens.result = {
    title: 'النتيجة',
    mount: function (params, root) {
      var p = params.result ? Promise.resolve(params.result) : EX.db.get('results', params.resultId);
      return p.then(function (res) {
        if (!res) {
          EX.setHeader('النتيجة', { back: true });
          root.innerHTML = emptyCard('النتيجة غير موجودة', 'ربما تم حذفها.',
            '<button class="btn btn-primary" type="button" data-home>الرئيسية</button>');
          root.querySelector('[data-home]').onclick = function () { EX.go('home'); };
          return;
        }
        return EX.db.get('subjects', res.subjectId).then(function (subject) {
          var name = subject ? subject.name : 'مادة محذوفة';
          EX.setHeader('نتيجة: ' + name, {
            back: true,
            onBack: function () {
              if (subject) EX.go('subject', { subjectId: subject.id });
              else EX.go('home');
            }
          });

          root.innerHTML =
            '<section class="card score-card">' +
            '<div class="score-ring" data-ring><span data-percent>' + U.num(res.percent) + '٪</span></div>' +
            '<p class="score-line"><b data-score>' + U.num(res.score) + '</b> من ' + U.num(res.total) + '</p>' +
            '<p class="verdict" data-verdict>' + U.esc(verdict(res.percent)) + '</p>' +
            '<div class="score-meta muted small">' +
            '<span>' + U.esc(U.fmtDateTime(res.finishedAt)) + '</span>' +
            '<span>المدة: ' + U.esc(timeTaken(res)) + '</span>' +
            '</div>' +
            '</section>' +
            '<div class="section-head"><h2>المراجعة</h2><span class="muted small">اضغط على الإجابة القصيرة لتصحيحها</span></div>' +
            '<div class="card-list" data-review></div>' +
            '<div class="stack">' +
            (subject ? '<button class="btn btn-primary btn-block" type="button" data-again>امتحان جديد في نفس المادة</button>' : '') +
            '<button class="btn btn-ghost btn-block" type="button" data-history>السجل</button>' +
            '<button class="btn btn-ghost btn-block" type="button" data-home>الرئيسية</button>' +
            '</div>';

          var review = root.querySelector('[data-review]');
          var ring = root.querySelector('[data-ring]');

          function paintScore() {
            root.querySelector('[data-percent]').textContent = U.num(res.percent) + '٪';
            root.querySelector('[data-score]').textContent = U.num(res.score);
            root.querySelector('[data-verdict]').textContent = verdict(res.percent);
            var low = res.percent < 50;
            ring.classList.toggle('is-low', low);
            ring.style.background = 'conic-gradient(' +
              (low ? 'var(--danger)' : 'var(--primary)') + ' ' + (res.percent * 3.6) + 'deg, ' +
              (low ? 'var(--danger-soft)' : 'var(--primary-soft)') + ' 0deg)';
          }

          function reviewHtml() {
            return res.answers.map(function (a, i) {
              var short = a.type === 'short';
              var given = a.given && String(a.given).trim() ? a.given : '';
              return '<article class="card review-item ' + (a.isCorrect ? 'is-correct' : 'is-wrong') + '" data-item="' + i + '">' +
                '<div class="q-top"><span class="q-num">' + U.num(i + 1) + '</span>' +
                typeBadge(a.type) +
                '<span class="mark ' + (a.isCorrect ? 'mark-ok' : 'mark-bad') + '">' +
                (a.isCorrect ? 'صحيحة' : 'خاطئة') + (a.manual ? ' (يدويًا)' : '') + '</span></div>' +
                '<p class="q-text">' + U.esc(a.text) + '</p>' +
                '<p class="answer-line">إجابتك: ' +
                (given ? '<b>' + U.esc(given) + '</b>' : '<span class="muted">بدون إجابة</span>') + '</p>' +
                '<p class="answer-line">الإجابة الصحيحة: <b>' + U.esc(a.correct) + '</b></p>' +
                (a.explanation ? '<p class="expl"><b>التفسير:</b> ' + U.esc(a.explanation) + '</p>' : '') +
                (short ? '<div class="override"><span class="muted small">تصحيح يدوي:</span>' +
                  '<button class="btn btn-sm ' + (a.isCorrect ? 'btn-ok' : 'btn-ghost') + '" type="button" data-ok="' + i + '">صحيحة</button>' +
                  '<button class="btn btn-sm ' + (!a.isCorrect ? 'btn-danger' : 'btn-ghost') + '" type="button" data-bad="' + i + '">خاطئة</button>' +
                  '</div>' : '') +
                '</article>';
            }).join('');
          }

          function bindReview() {
            review.querySelectorAll('[data-ok]').forEach(function (b) {
              b.onclick = function () { override(Number(b.getAttribute('data-ok')), true); };
            });
            review.querySelectorAll('[data-bad]').forEach(function (b) {
              b.onclick = function () { override(Number(b.getAttribute('data-bad')), false); };
            });
          }

          function override(i, val) {
            var a = res.answers[i];
            if (!a || a.type !== 'short' || a.isCorrect === val) return;
            a.isCorrect = val;
            a.manual = true;
            E.rescore(res);
            paintScore();
            review.innerHTML = reviewHtml();
            bindReview();
            EX.db.put('results', res).then(function () {
              U.toast('تم تحديث الدرجة', 'ok');
            }).catch(function () {
              U.toast('تعذر حفظ التعديل', 'bad');
            });
          }

          review.innerHTML = reviewHtml();
          bindReview();
          paintScore();

          var again = root.querySelector('[data-again]');
          if (again) again.onclick = function () { EX.go('subject', { subjectId: res.subjectId }); };
          root.querySelector('[data-history]').onclick = function () { EX.go('history', { subjectId: res.subjectId }); };
          root.querySelector('[data-home]').onclick = function () { EX.go('home'); };
        });
      });
    }
  };

  // ---------------- history ----------------
  EX.screens.history = {
    title: 'السجل',
    mount: function (params, root) {
      var subjectId = params.subjectId || '';
      return loadAll().then(function (all) {
        var subjects = {};
        all.subjects.forEach(function (s) { subjects[s.id] = s; });
        var rows = all.results.filter(function (r) { return !subjectId || r.subjectId === subjectId; });
        var title = subjectId && subjects[subjectId] ? 'سجل: ' + subjects[subjectId].name : 'السجل الكامل';
        EX.setHeader(title, { back: true, onBack: function () {
          if (subjectId) EX.go('subject', { subjectId: subjectId });
          else EX.go('home');
        } });

        if (!rows.length) {
          root.innerHTML = emptyCard('لا توجد نتائج بعد', 'أنهِ امتحانًا واحدًا على الأقل ليظهر هنا.',
            '<button class="btn btn-primary" type="button" data-home>الرئيسية</button>');
          root.querySelector('[data-home]').onclick = function () { EX.go('home'); };
          return;
        }

        root.innerHTML = '<p class="muted small">' + U.num(rows.length) + ' نتيجة، الأحدث أولًا</p>' +
          '<div class="card-list">' + rows.map(function (r) {
            var subj = subjects[r.subjectId];
            return '<button class="card history-row" type="button" data-result="' + U.esc(r.id) + '">' +
              '<span class="history-main">' +
              '<span class="history-title">' + U.esc(subj ? subj.name : 'مادة محذوفة') + '</span>' +
              '<span class="muted small">' + U.esc(U.fmtDateTime(r.finishedAt)) + '</span>' +
              '</span>' +
              '<span class="history-score"><b>' + U.num(r.percent) + '٪</b>' +
              '<span class="muted small">' + U.num(r.score) + ' من ' + U.num(r.total) + '</span></span>' +
              '</button>';
          }).join('') + '</div>';

        root.querySelectorAll('[data-result]').forEach(function (b) {
          b.onclick = function () { EX.go('result', { resultId: b.getAttribute('data-result') }); };
        });
      });
    }
  };
})();
