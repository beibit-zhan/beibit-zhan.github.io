// Жиналған Code.gs-ті жалған SpreadsheetApp-пен іске қосады
const { test } = require('node:test'), A = require('assert'), fs = require('fs'), vm = require('vm'), crypto = require('crypto'), H = require('./helpers.js');
test('Code.gs толық цикл, Sheets түрлендірулеріне төзімді', () => {
  require('../tools/build.js');
  const sheets = {}, props = {};
  const mk = () => { const d = [], f = {}; let max = 5; return { d,
    getLastRow: () => { let n = d.length; while (n && !(d[n - 1] || []).some(x => x !== '' && x !== undefined)) n--; return n; },
    getMaxRows: () => max, insertRowsAfter: (_, n) => { max += n; }, setFrozenRows() { },
    appendRow(r) { this.getRange(this.getLastRow() + 1, 1, 1, r.length).setValues([r]); }, deleteRows(r, n) { A.ok(n < max - 1, 'барлық жолды өшіруге болмайды'); d.splice(r - 1, n); max -= n; },
    getRange(r, c, h = 1, w = 1) { A.ok(r + h - 1 <= max, 'тор сыртында'); const R = {
      setNumberFormats(m) { m.forEach((x, i) => x.forEach((v, j) => f[(r + i) + ',' + (c + j)] = v)); return R; }, setFontWeight: () => R,
      setValues(m) { A.equal(m.length, h); m.forEach((x, i) => { A.equal(x.length, w); d[r - 1 + i] = d[r - 1 + i] || []; x.forEach((v, j) => {
        if (typeof v === 'string') { A.ok(!/^[=+]/.test(v), 'формула: ' + v); if (f[(r + i) + ',' + (c + j)] !== '@' && /^\d+[\/-]\d+/.test(v)) v = new Date(); }
        d[r - 1 + i][c - 1 + j] = v; }); }); return R; },
      getValues: () => Array.from({ length: h }, (_, i) => Array.from({ length: w }, (_, j) => (d[r - 1 + i] || [])[c - 1 + j] ?? '')),
      getValue: () => (d[r - 1] || [])[c - 1] ?? '', clearContent() { for (let i = 0; i < h; i++) d[r - 1 + i] = []; } }; return R; } }; };
  const ss = { getSheetByName: n => sheets[n] || null, insertSheet: n => sheets[n] = mk() };
  const files = {}; let locks = 0;
  const ctx = vm.createContext({ SpreadsheetApp: { getActive: () => ss, flush() { }, create: n => { const id = 'f' + Object.keys(files).length, sh = mk(); return files[id] = { n, getId: () => id, getSheets: () => [sh] }; }, openById: id => { if (!files[id]) throw new Error('жоқ'); return files[id]; } }, Logger: { log() { } }, LockService: { getScriptLock: () => ({ waitLock() { locks++; }, releaseLock() { } }) },
    Utilities: { getUuid: () => crypto.randomUUID() }, PropertiesService: { getScriptProperties: () => ({ getProperty: k => props[k], setProperty: (k, v) => props[k] = v }) },
    ContentService: { MimeType: {}, createTextOutput: s => ({ s, setMimeType() { return this; } }) } });
  vm.runInContext(fs.readFileSync(__dirname + '/../apps-script/Code.gs', 'utf8'), ctx);
  ctx.setup(); sheets['Баптау'].d[0][1] = 'CODE';
  const call = d => { const r = JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(d) } }).s); if (r.error) throw new Error(r.error); return r; };
  const { reg, T, id } = H.scenario(call);
  A.equal(JSON.stringify(call({ action: 'catalog' }).tests), JSON.stringify([{ id, title: 'Т1', groups: ['A-9-26'] }]));
  const S = reg('stud', { group: '9-26' }), S1 = reg('007');
  A.throws(() => call({ action: 'start', token: S, testId: id }), /ашық емес/);
  const p = call({ action: 'start', token: S1, testId: id }).attempt;
  A.ok(p.questions[0].options.includes('1/2') && p.questions[0].options.includes('=2') && p.questions[0].text === '=1+1');
  call({ action: 'save', token: S1, attemptId: p.id, answers: H.right(p, ['=2', 'a', 'c']), exits: 1 });
  A.equal(call({ action: 'submit', token: S1, attemptId: p.id }).result.score, 4);
  const users = sheets['Пайдаланушылар'].d; A.equal(users.find(r => r[0] === 'stud')[4], '9-26'); // күнге айналмайды
  users.forEach(r => r.length = 9); // testId бағаны жоқ ескі парақ
  A.deepEqual(Array.from(call({ action: 'tStudents', token: T }).students, s => s.login), ['007']);
  // extra бағаны жоқ ескі парақ: нәтиже оқылады, рұқсат жазылады
  sheets['Нәтижелер'].d.forEach(r => r.length = 19); sheets['Тесттер'].d.forEach(r => r.length = 12); // pick бағаны да жоқ
  A.equal(call({ action: 'tTest', token: T, id }).test.pick, 0);
  A.throws(() => call({ action: 'start', token: S1, testId: id }), /таусылды/);
  call({ action: 'tAllowRetake', token: T, attemptId: p.id });
  const p2 = call({ action: 'start', token: S1, testId: id }).attempt; A.notEqual(p2.id, p.id);
  call({ action: 'submit', token: S1, attemptId: p2.id }); call({ action: 'tDeleteAttempt', token: T, attemptId: p2.id });
  const t = call({ action: 'tTest', token: T, id }).test; t.questions.pop(); call({ action: 'tSaveTest', token: T, test: t });
  A.equal(call({ action: 'tTest', token: T, id }).test.questions.length, 1);
  A.equal(call({ action: 'tStats', token: T }).attempts[0].exits, 1);
  A.throws(() => call({ action: 'tDeleteStudent', token: T, target: 'stud' }), /табылмады/); reg('del');
  call({ action: 'tDeleteStudent', token: T, target: 'del' }); A.ok(!users.some(r => r[0] === 'del')); A.ok(call({ action: 'home', token: S1 }).results.length === 1);
  // камера: фото бөлек файлға, құлыпсыз жазылады; нәтижемен бірге өшеді
  const ct = call({ action: 'tTest', token: T, id }).test; call({ action: 'tSaveTest', token: T, test: Object.assign(ct, { camera: 1, attempts: 0 }) });
  const img = 'data:image/jpeg;base64,' + 'A'.repeat(400), c1 = call({ action: 'start', token: S1, testId: id, cam: 'on' }).attempt, was = locks;
  for (const kind of ['start', 'noface', 'exit']) A.ok(call({ action: 'photo', token: S1, attemptId: c1.id, kind, sec: 7, img }).ok);
  A.equal(locks, was); A.equal(Object.keys(files).length, 1); A.equal(files.f0.n, 'Тест платформасы: фотолар');
  call({ action: 'submit', token: S1, attemptId: c1.id, ev: [[7, 'noface']] });
  A.equal(JSON.stringify(call({ action: 'tPhotos', token: T, attemptId: c1.id }).photos.map(p => [p.sec, p.kind, p.img === img])), '[[7,"start",true],[7,"noface",true],[7,"exit",true]]');
  A.equal(JSON.stringify(call({ action: 'tStats', token: T }).attempts.find(x => x.id === c1.id).cam.ev), '[[7,"noface"]]');
  const ph = files.f0.getSheets()[0]; ph.d[1][1] = Date.now() - 31 * 864e5; props.PURGED = ''; // 31 күн бұрынғы фото
  call({ action: 'catalog' }); A.equal(ph.getLastRow(), 3); A.ok(props.PURGED);
  call({ action: 'tDeleteAttempt', token: T, attemptId: c1.id }); A.equal(files.f0.getSheets()[0].getLastRow(), 1);
  call({ action: 'tDeleteTest', token: T, id }); A.equal(call({ action: 'tTests', token: T }).tests.length, 0);
});
