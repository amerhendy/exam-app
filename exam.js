/* exam.js — question validation, exam generation, grading, scoring */
(function () {
  'use strict';

  var U = EX.util;
  var TYPES = ['mcq', 'tf', 'short', 'comp'];
  var TYPE_LABEL = {
    mcq: 'اختيار من متعدد',
    tf: 'صح / خطأ',
    short: 'إجابة قصيرة',
    comp: 'فهم واستيعاب'
  };
  var DIFF_LABEL = { easy: 'سهل', medium: 'متوسط', hard: 'صعب' };
  var SKILL_LABEL = { recall: 'تذكّر', understand: 'فهم', apply: 'تطبيق', infer: 'استنتاج' };

  function str(v) { return v === null || v === undefined ? '' : String(v); }
  function trim(v) { return str(v).trim(); }

  // Validate + normalise one question object. Returns null when unusable.
  function sanitizeQuestion(raw, subjectId) {
    if (!raw || typeof raw !== 'object') return null;
    var text = trim(raw.text);
    if (!text) return null;
    var type = TYPES.indexOf(raw.type) >= 0 ? raw.type : '';
    if (!type) return null;

    var q = {
      id: U.uid('q'),
      subjectId: subjectId || trim(raw.subjectId),
      type: type,
      text: text,
      options: [],
      correctIndex: null,
      correctText: '',
      acceptedAnswers: [],
      explanation: trim(raw.explanation),
      difficulty: DIFF_LABEL[raw.difficulty] ? raw.difficulty : 'medium',
      skill: SKILL_LABEL[raw.skill] ? raw.skill : 'recall',
      sourcePage: trim(raw.sourcePage),
      createdAt: U.nowISO()
    };

    if (type === 'mcq' || type === 'comp') {
      var opts = Array.isArray(raw.options) ? raw.options.map(trim).filter(Boolean) : [];
      if (opts.length < 2) return null;
      var ci = Math.floor(Number(raw.correctIndex));
      if (!isFinite(ci) || ci < 0 || ci >= opts.length) ci = 0;
      q.options = opts;
      q.correctIndex = ci;
      q.correctText = opts[ci];
    } else if (type === 'tf') {
      var ct = trim(raw.correctText);
      q.correctText = /^(صح|صحيح|true|نعم|1)$/i.test(ct) ? 'صح' : 'خطأ';
    } else {
      q.correctText = trim(raw.correctText);
      var acc = Array.isArray(raw.acceptedAnswers) ? raw.acceptedAnswers.map(trim).filter(Boolean) : [];
      if (q.correctText && acc.indexOf(q.correctText) < 0) acc.unshift(q.correctText);
      if (!acc.length) return null;
      q.acceptedAnswers = acc;
      if (!q.correctText) q.correctText = acc[0];
    }
    return q;
  }

  // Choose questions: prefer ones not used in the subject's last two exams.
  function pickQuestions(pool, count, recentIds, rng) {
    var recent = {};
    (recentIds || []).forEach(function (id) { recent[id] = true; });
    var fresh = [], used = [];
    pool.forEach(function (q) { (recent[q.id] ? used : fresh).push(q); });
    var need = Math.min(count, pool.length);
    var picked = U.shuffle(fresh, rng).slice(0, need);
    if (picked.length < need) {
      picked = picked.concat(U.shuffle(used, rng).slice(0, need - picked.length));
    }
    return U.shuffle(picked, rng);
  }

  function buildExam(subjectId, pool, opts) {
    opts = opts || {};
    var seed = (Math.random() * 0xffffffff) >>> 0;
    var rng = U.mulberry32(seed);
    var wanted = opts.count && opts.count > 0 ? opts.count : pool.length;
    var picked = pickQuestions(pool, wanted, opts.recentIds, rng);
    return {
      id: U.uid('ex'),
      subjectId: subjectId,
      createdAt: U.nowISO(),
      questionIds: picked.map(function (q) { return q.id; }),
      orderSeed: seed,
      minutes: opts.minutes ? Number(opts.minutes) : null
    };
  }

  // Rebuild the exact exam view (question order + option order) from a saved exam.
  function buildItems(exam, byId) {
    var base = String(exam.orderSeed);
    return (exam.questionIds || []).map(function (qid) {
      var q = byId[qid];
      if (!q) return null;
      var item = { q: q, options: [], correctText: '' };
      if (q.type === 'mcq' || q.type === 'comp') {
        var rng = U.mulberry32(U.hashStr(base + ':' + qid));
        var order = U.shuffle(q.options.map(function (_, k) { return k; }), rng);
        item.options = order.map(function (k) { return q.options[k]; });
        item.correctText = q.options[q.correctIndex] || '';
      } else if (q.type === 'tf') {
        item.options = ['صح', 'خطأ'];
        item.correctText = q.correctText === 'صح' ? 'صح' : 'خطأ';
      } else {
        item.correctText = q.correctText || (q.acceptedAnswers || [])[0] || '';
      }
      return item;
    }).filter(Boolean);
  }

  function gradeAnswer(item, given) {
    if (given === null || given === undefined || trim(given) === '') return false;
    var g = String(given);
    if (item.q.type === 'short') {
      var n = U.normalize(g);
      if (!n) return false;
      var acc = (item.q.acceptedAnswers || []).slice();
      if (item.correctText) acc.push(item.correctText);
      for (var i = 0; i < acc.length; i++) {
        if (U.normalize(acc[i]) === n) return true;
      }
      return false;
    }
    if (g === item.correctText) return true;
    return U.normalize(g) === U.normalize(item.correctText);
  }

  function rescore(result) {
    var answers = result.answers || [];
    var total = answers.length;
    var score = answers.filter(function (a) { return !!a.isCorrect; }).length;
    result.total = total;
    result.score = score;
    result.percent = total ? Math.round((score * 100) / total) : 0;
    return result;
  }

  function makeResult(exam, items, answersMap, startedAt, finishedAt) {
    var answers = items.map(function (item) {
      var given = answersMap[item.q.id];
      if (given === undefined || given === null) given = '';
      return {
        questionId: item.q.id,
        given: String(given),
        correct: item.correctText,
        isCorrect: gradeAnswer(item, given),
        // snapshot: review stays readable even if the bank changes later
        type: item.q.type,
        text: item.q.text,
        options: item.options.slice(),
        explanation: item.q.explanation || '',
        skill: item.q.skill,
        difficulty: item.q.difficulty,
        sourcePage: item.q.sourcePage
      };
    });
    return rescore({
      id: U.uid('res'),
      examId: exam.id,
      subjectId: exam.subjectId,
      startedAt: startedAt || exam.createdAt,
      finishedAt: finishedAt || U.nowISO(),
      score: 0,
      total: answers.length,
      percent: 0,
      answers: answers
    });
  }

  function recentIdsFromExams(exams) {
    var ids = [];
    (exams || []).forEach(function (e) {
      (e.questionIds || []).forEach(function (id) {
        if (ids.indexOf(id) < 0) ids.push(id);
      });
    });
    return ids;
  }

  EX.exam = {
    TYPES: TYPES,
    TYPE_LABEL: TYPE_LABEL,
    DIFF_LABEL: DIFF_LABEL,
    SKILL_LABEL: SKILL_LABEL,
    sanitizeQuestion: sanitizeQuestion,
    pickQuestions: pickQuestions,
    buildExam: buildExam,
    buildItems: buildItems,
    gradeAnswer: gradeAnswer,
    rescore: rescore,
    makeResult: makeResult,
    recentIdsFromExams: recentIdsFromExams
  };
})();
