/* db.js — storage: IndexedDB (primary) with a localStorage fallback.
 * Stores: subjects, questions, exams, results, settings.
 */
(function () {
  'use strict';

  var DB_NAME = 'examdb';
  var DB_VERSION = 1;
  var LS_PREFIX = 'examdb.ls.';
  var mode = 'idb';
  var dbp = null;
  var readyP = null;

  function openIDB() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('no-indexeddb')); return; }
      var req;
      try { req = indexedDB.open(DB_NAME, DB_VERSION); }
      catch (e) { reject(e); return; }

      var settled = false;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        reject(new Error('idb-open-timeout'));
      }, 4000);

      req.onupgradeneeded = function () {
        var db = req.result;
        if (!db.objectStoreNames.contains('subjects')) {
          db.createObjectStore('subjects', { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
        }
        if (!db.objectStoreNames.contains('questions')) {
          var qs = db.createObjectStore('questions', { keyPath: 'id' });
          qs.createIndex('subjectId', 'subjectId');
          qs.createIndex('type', 'type');
        }
        if (!db.objectStoreNames.contains('exams')) {
          var es = db.createObjectStore('exams', { keyPath: 'id' });
          es.createIndex('subjectId', 'subjectId');
          es.createIndex('createdAt', 'createdAt');
        }
        if (!db.objectStoreNames.contains('results')) {
          var rs = db.createObjectStore('results', { keyPath: 'id' });
          rs.createIndex('subjectId', 'subjectId');
          rs.createIndex('examId', 'examId');
          rs.createIndex('finishedAt', 'finishedAt');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
      };
      req.onsuccess = function () {
        if (settled) return;
        settled = true; clearTimeout(timer);
        resolve(req.result);
      };
      req.onerror = function () {
        if (settled) return;
        settled = true; clearTimeout(timer);
        reject(req.error || new Error('idb-open-failed'));
      };
      req.onblocked = function () {
        if (settled) return;
        settled = true; clearTimeout(timer);
        reject(new Error('idb-blocked'));
      };
    });
  }

  function idbRun(storeName, txMode, fn) {
    return dbp.then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx, os;
        try {
          tx = db.transaction(storeName, txMode);
          os = tx.objectStore(storeName);
        } catch (e) { reject(e); return; }
        var captured, got = false;
        var r;
        try { r = fn(os); } catch (e) { reject(e); return; }
        if (r && typeof r === 'object' && 'onsuccess' in r) {
          r.onsuccess = function () { captured = r.result; got = true; };
        }
        tx.oncomplete = function () { resolve(got ? captured : undefined); };
        tx.onerror = function () { reject(tx.error || new Error('tx-failed')); };
        tx.onabort = function () { reject(tx.error || new Error('tx-aborted')); };
      });
    });
  }

  function lsAll(store) {
    try {
      var raw = localStorage.getItem(LS_PREFIX + store);
      var v = raw ? JSON.parse(raw) : [];
      return Array.isArray(v) ? v : [];
    } catch (e) { return []; }
  }

  function lsSave(store, arr) {
    try { localStorage.setItem(LS_PREFIX + store, JSON.stringify(arr)); }
    catch (e) { throw new Error('storage-full'); }
  }

  function keyOf(store, obj) { return store === 'settings' ? obj.key : obj.id; }

  function ready() {
    if (readyP) return readyP;
    readyP = openIDB().then(function (db) {
      dbp = Promise.resolve(db);
      mode = 'idb';
      return mode;
    }).catch(function () {
      mode = 'ls';
      dbp = null;
      return mode;
    });
    return readyP;
  }

  var api = {
    ready: ready,
    mode: function () { return mode; },

    all: function (store) {
      return ready().then(function () {
        if (mode === 'idb') {
          return idbRun(store, 'readonly', function (os) { return os.getAll(); });
        }
        return lsAll(store);
      });
    },

    get: function (store, key) {
      return ready().then(function () {
        if (mode === 'idb') {
          return idbRun(store, 'readonly', function (os) { return os.get(key); });
        }
        var arr = lsAll(store);
        for (var i = 0; i < arr.length; i++) {
          if (keyOf(store, arr[i]) === key) return arr[i];
        }
        return null;
      });
    },

    put: function (store, obj) {
      return ready().then(function () {
        if (mode === 'idb') {
          return idbRun(store, 'readwrite', function (os) { return os.put(obj); });
        }
        var arr = lsAll(store), k = keyOf(store, obj), idx = -1;
        for (var i = 0; i < arr.length; i++) {
          if (keyOf(store, arr[i]) === k) { idx = i; break; }
        }
        if (idx >= 0) arr[idx] = obj; else arr.push(obj);
        lsSave(store, arr);
        return k;
      });
    },

    del: function (store, key) {
      return ready().then(function () {
        if (mode === 'idb') {
          return idbRun(store, 'readwrite', function (os) { return os.delete(key); });
        }
        var arr = lsAll(store).filter(function (row) { return keyOf(store, row) !== key; });
        lsSave(store, arr);
        return true;
      });
    },

    bulkPut: function (store, items) {
      items = items || [];
      if (!items.length) return Promise.resolve(0);
      return ready().then(function () {
        if (mode === 'idb') {
          return idbRun(store, 'readwrite', function (os) {
            items.forEach(function (it) { os.put(it); });
            return null;
          }).then(function () { return items.length; });
        }
        var arr = lsAll(store);
        var index = {};
        arr.forEach(function (row, i) { index[keyOf(store, row)] = i; });
        items.forEach(function (it) {
          var k = keyOf(store, it);
          if (index[k] !== undefined) arr[index[k]] = it;
          else { index[k] = arr.length; arr.push(it); }
        });
        lsSave(store, arr);
        return items.length;
      });
    },

    clear: function (store) {
      return ready().then(function () {
        if (mode === 'idb') {
          return idbRun(store, 'readwrite', function (os) { return os.clear(); });
        }
        lsSave(store, []);
        return true;
      });
    },

    count: function (store) {
      return ready().then(function () {
        if (mode === 'idb') {
          return idbRun(store, 'readonly', function (os) { return os.count(); });
        }
        return lsAll(store).length;
      });
    },

    delWhere: function (store, predicate) {
      return api.all(store).then(function (rows) {
        var doomed = rows.filter(predicate);
        return doomed.reduce(function (p, row) {
          return p.then(function () { return api.del(store, keyOf(store, row)); });
        }, Promise.resolve()).then(function () { return doomed.length; });
      });
    },

    getSetting: function (key, fallback) {
      return api.get('settings', key).then(function (row) {
        return row && row.value !== undefined ? row.value : fallback;
      }).catch(function () { return fallback; });
    },

    setSetting: function (key, value) {
      return api.put('settings', { key: key, value: value });
    },

    // Remove a subject and everything that hangs off it.
    deleteSubject: function (subjectId) {
      return api.delWhere('questions', function (q) { return q.subjectId === subjectId; })
        .then(function () { return api.delWhere('exams', function (e) { return e.subjectId === subjectId; }); })
        .then(function () { return api.delWhere('results', function (r) { return r.subjectId === subjectId; }); })
        .then(function () { return api.del('subjects', subjectId); });
    },

    // Seed the embedded content (data.js) on first run, and again when the
    // embedded content version is newer than what this device already has.
    installContent: function (force) {
      var data = window.EXAM_DATA;
      if (!data || !Array.isArray(data.subjects)) return Promise.reject(new Error('data-missing'));
      var version = Number(data.version || 1);
      return Promise.all([api.all('subjects'), api.getSetting('content.version', 0)]).then(function (res) {
        var existing = res[0];
        var stored = Number(res[1] || 0);
        if (existing.length && stored >= version && !force) {
          return { subjects: 0, questions: 0, skipped: true };
        }
        var subjects = [], questions = [];
        data.subjects.forEach(function (raw, si) {
          if (!raw || !raw.name) return;
          var sid = raw.id || ('sub-' + (si + 1));
          subjects.push({
            id: sid,
            name: raw.name,
            grade: raw.grade || '',
            order: si,
            sourceFile: raw.sourceFile || '',
            pdfUrl: raw.pdfUrl || '',
            note: raw.note || '',
            createdAt: EX.util.nowISO()
          });
          (raw.questions || []).forEach(function (q, qi) {
            var clean = EX.exam.sanitizeQuestion(q, sid);
            if (!clean) return;
            clean.id = sid + '-q' + (qi + 1);
            questions.push(clean);
          });
        });
        var keep = {};
        subjects.forEach(function (s) { keep[s.id] = true; });
        var gone = existing.filter(function (s) { return !keep[s.id]; }).map(function (s) { return s.id; });
        return api.clear('subjects')
          .then(function () { return api.clear('questions'); })
          .then(function () {
            // Results and exams of subjects that no longer ship would dangle.
            return gone.reduce(function (p, sid) {
              return p.then(function () { return api.delWhere('exams', function (e) { return e.subjectId === sid; }); })
                .then(function () { return api.delWhere('results', function (r) { return r.subjectId === sid; }); });
            }, Promise.resolve());
          })
          .then(function () { return api.bulkPut('subjects', subjects); })
          .then(function () { return api.bulkPut('questions', questions); })
          .then(function () { return api.setSetting('content.version', version); })
          .then(function () { return { subjects: subjects.length, questions: questions.length }; });
      });
    }
  };

  EX.db = api;
})();
