const { test } = require('node:test'), A = require('assert'), H = require('./helpers.js'), Core = require('../js/core.js');
const setup = () => { const m = H.memory(); return Object.assign(m, H.scenario(m.call)); };
const OK = ['=2', 'a', 'c'];

test('тіркелу: код, қос логин, топ жазылуы', () => {
  const { call, reg, db } = setup();
  A.throws(() => reg('x1x', { role: 'teacher', code: 'bad' }), /Шақыру коды/);
  reg('stud'); A.throws(() => reg('STUD'), /бос емес/);
  reg('stud2', { group: 'a 9–26' }); // латын a
  A.equal(db.T.users.find(u => u.login === 'stud2').group, 'A-9-26'); // оқытушы жазған түрі
  A.throws(() => call({ action: 'login', login: 'stud', hash: 'x' }), /қате/);
  A.ok(call({ action: 'login', login: ' Stud ', hash: H.sha('stud') }).token);
});
test('рұқсат: студент оқытушы әрекетін жасай алмайды, жалған токен өтпейді', () => {
  const { call, reg, id, T } = setup(), S = reg('stud');
  for (const action of ['tTests', 'tTest', 'tStats', 'tStudents', 'tDeleteTest', 'tSaveTest']) A.throws(() => call({ action, token: S, id }), /рұқсат/);
  A.throws(() => call({ action: 'home', token: S.replace('stud', 'teach') }), /Сессия/);
  A.throws(() => call({ action: 'constructor' }), /Белгісіз/);
  const T2 = reg('teach2', { role: 'teacher', code: 'CODE' });
  A.throws(() => call({ action: 'tTest', token: T2, id }), /табылмады/);
  A.equal(call({ action: 'tStats', token: T2 }).tests.length, 0);
});
test('дұрыс жауап студентке жіберілмейді, баллды сервер есептейді', () => {
  const { call, reg, id, T } = setup(), S = reg('stud');
  const p = call({ action: 'start', token: S, testId: id }).attempt;
  A.ok(!JSON.stringify(p).includes('correct')); A.equal(p.left, 600000);
  const r = call({ action: 'submit', token: S, attemptId: p.id, answers: H.right(p, OK) }).result;
  A.deepEqual([r.score, r.max, r.percent, r.passed], [4, 4, 100, true]);
  A.deepEqual(r.sections.map(s => s.max), [1, 3]);
  const again = call({ action: 'submit', token: S, attemptId: p.id, answers: [] }).result;
  A.equal(again.score, 4); A.equal(call({ action: 'tStats', token: T }).attempts.length, 1);
  A.throws(() => call({ action: 'start', token: S, testId: id }), /таусылды/);
});
test('бірнеше дұрыс жауап толық сәйкессе ғана саналады', () => {
  const { call, reg, id } = setup(), S = reg('stud'), p = call({ action: 'start', token: S, testId: id }).attempt;
  A.equal(call({ action: 'submit', token: S, attemptId: p.id, answers: H.right(p, ['=2', 'a']) }).result.score, 1);
});
test('1 рет шығу — жалғасады, 2 рет — аяқталып, жауап сақталады; қайта кіру нөлдемейді', () => {
  const { call, reg, id } = setup(), S = reg('stud'), p = call({ action: 'start', token: S, testId: id }).attempt, answers = H.right(p, OK);
  A.ok(call({ action: 'save', token: S, attemptId: p.id, answers, exits: 1 }).ok);
  A.equal(call({ action: 'start', token: S, testId: id }).attempt.exits, 1);
  A.ok(call({ action: 'save', token: S, attemptId: p.id, exits: 0 }).ok);
  const r = call({ action: 'save', token: S, attemptId: p.id, exits: 2 }).result;
  A.equal(r.reason, 'exit'); A.equal(r.score, 4);
});
test('уақыты өткен талпыныс сақталған жауаппен жабылады', () => {
  const { call, reg, id, T, db } = setup(), S = reg('stud'), p = call({ action: 'start', token: S, testId: id }).attempt;
  call({ action: 'save', token: S, attemptId: p.id, answers: H.right(p, ['=2']) });
  db.t += 600000 + Core.GRACE + 1;
  A.equal(call({ action: 'submit', token: S, attemptId: p.id, answers: H.right(p, OK) }).result.score, 1);
  const S2 = reg('stud2'), p2 = call({ action: 'start', token: S2, testId: id }).attempt; A.ok(p2);
  db.t += 600000 + Core.GRACE + 1;
  A.ok(call({ action: 'tStats', token: T }).attempts.every(a => a.status === 'done'));
});
test('топ рұқсаты, күй, тапсыру кезінде өзгертуге тыйым', () => {
  const { call, reg, id, T } = setup(), S = reg('stud'), O = reg('other', { group: 'Б-1' });
  A.equal(call({ action: 'home', token: O }).tests.length, 0);
  A.throws(() => call({ action: 'start', token: O, testId: id }), /ашық емес/);
  A.equal(call({ action: 'home', token: S }).tests.length, 1);
  call({ action: 'start', token: S, testId: id });
  const t = call({ action: 'tTest', token: T, id }).test;
  A.throws(() => call({ action: 'tSaveTest', token: T, test: t }), /тапсырып жатқан/);
  A.throws(() => call({ action: 'tDeleteTest', token: T, id }), /тапсырып жатқан/);
});
test('тестті сақтау: ID тұрақты, бос жауап алынады, қате хабарланады', () => {
  const { call, T, id } = setup(), t = call({ action: 'tTest', token: T, id }).test, ids = t.questions.map(q => q.id);
  t.questions[0].options.splice(0, 0, ' '); t.questions[0].correct = [2];
  call({ action: 'tSaveTest', token: T, test: t });
  const n = call({ action: 'tTest', token: T, id }).test;
  A.deepEqual(n.questions.map(q => q.id), ids); A.deepEqual(n.questions[0].correct, [1]);
  t.questions[0].correct = []; A.throws(() => call({ action: 'tSaveTest', token: T, test: t }), /1-сұрақ: дұрыс жауап/);
});
test('құпиясөз жаңарса, ескі сессия жарамсыз; топ ауысса, статистика жаңа топпен', () => {
  const { call, reg, T, id } = setup(), S = reg('stud');
  const p = call({ action: 'start', token: S, testId: id }).attempt; call({ action: 'submit', token: S, attemptId: p.id });
  call({ action: 'tUpdateStudent', token: T, target: 'stud', group: 'Б-2' });
  A.equal(call({ action: 'tStats', token: T }).attempts[0].group, 'Б-2');
  call({ action: 'tResetPass', token: T, target: 'stud', hash: H.sha('new') });
  A.throws(() => call({ action: 'home', token: S }), /Сессия/);
  A.throws(() => call({ action: 'tResetPass', token: T, target: 'teach', hash: H.sha('n') }), /табылмады/);
});
test('sha256.js Node нұсқасымен бірдей', () => {
  const s = require('../js/sha256.js');
  for (const x of ['', 'abc', 'Қазақша әріптер', 'a'.repeat(55), 'a'.repeat(56), 'ң'.repeat(200)]) A.equal(s(x), H.sha(x));
});
test('тіркелу тізімі: тек ашық тесттің атауы мен тобы, таңдалған топқа тіркеледі', () => {
  const { call, reg, id, T, db } = setup();
  A.deepEqual(call({ action: 'catalog' }), { tests: [{ id, title: 'Т1', groups: ['A-9-26'] }] });
  const S = reg('stud', { testId: id, group: 'A-9-26' });
  A.equal(call({ action: 'home', token: S }).tests[0].title, 'Т1');
  reg('stud2', { group: 'а 9 26' }); A.equal(db.T.users.find(u => u.login === 'stud2').group, 'A-9-26');
  A.throws(() => reg('stud3', { testId: id, group: 'Б-1' }), /ашық емес/);
  call({ action: 'tSetStatus', token: T, id, status: 'closed' });
  A.deepEqual(call({ action: 'catalog' }).tests, []); A.throws(() => reg('stud3', { testId: id, group: 'A-9-26' }), /ашық емес/);
});
test('қайта тапсыру: рұқсат бір талпыныс береді, ескі нәтиже сақталады, қайтаруға болады', () => {
  const { call, reg, id, T } = setup(), S = reg('stud'), start = () => call({ action: 'start', token: S, testId: id }).attempt;
  const p = start(); A.throws(() => call({ action: 'tAllowRetake', token: T, attemptId: p.id }), /аяқтаған жоқ/);
  call({ action: 'submit', token: S, attemptId: p.id, answers: H.right(p, OK) }); A.throws(start, /таусылды/);
  A.throws(() => call({ action: 'tAllowRetake', token: S, attemptId: p.id }), /рұқсат/);
  A.throws(() => call({ action: 'tAllowRetake', token: reg('teach2', { role: 'teacher', code: 'CODE' }), attemptId: p.id }), /табылмады/);
  call({ action: 'tAllowRetake', token: T, attemptId: p.id }); call({ action: 'tAllowRetake', token: T, attemptId: p.id, allow: false }); A.throws(start, /таусылды/);
  call({ action: 'tAllowRetake', token: T, attemptId: p.id }); A.equal(call({ action: 'home', token: S }).tests[0].used, 0);
  const p2 = start(); A.equal(p2.exits, 0); call({ action: 'submit', token: S, attemptId: p2.id }); A.throws(start, /таусылды/);
  A.deepEqual(call({ action: 'home', token: S }).results.map(r => r.score), [0, 4]);
});
test('берілетін сұрақ саны: 100 сұрақтан 25, бөлімдерге теңгеріліп, кездейсоқ', () => {
  const { call, reg, T, db } = setup();
  const mk = (sizes, pick, shuffle = true) => call({ action: 'tSaveTest', token: T, test: { title: 'B', status: 'open', minutes: 10, pass: 50, attempts: 0, pick, shuffle, sections: sizes.map((_, i) => ({ id: 'x' + i, name: 'S' + i })), questions: sizes.flatMap((n, i) => Array.from({ length: n }, (_, k) => ({ sec: 'x' + i, text: `${i}-${String(k).padStart(3, '0')}`, options: ['a', 'b'], correct: [0] }))) } }).id;
  const S = reg('stud'), run = id => { const a = call({ action: 'start', token: S, testId: id }).attempt; return { a, r: call({ action: 'submit', token: S, attemptId: a.id, answers: H.right(a, ['a']) }).result }; };
  const by = a => { const m = {}; a.questions.forEach(q => m[q.section] = (m[q.section] || 0) + 1); return m; };
  const id = mk([60, 38, 2], 25), x = run(id), y = run(id);
  A.equal(x.a.questions.length, 25); A.equal(new Set(x.a.questions.map(q => q.text)).size, 25); A.equal(x.r.max, 25); A.equal(x.r.percent, 100);
  A.deepEqual(by(x.a), by(y.a)); A.equal(by(x.a).S2, 1); A.ok(by(x.a).S0 >= 14 && by(x.a).S0 <= 16);
  A.notDeepEqual(x.a.questions.map(q => q.text).sort(), y.a.questions.map(q => q.text).sort());
  A.equal(call({ action: 'home', token: S }).tests.find(t => t.id === id).count, 25);
  A.equal(run(mk([3, 2], 0)).a.questions.length, 5); A.equal(run(mk([3, 2], 50)).a.questions.length, 5); A.equal(run(mk([3, 3, 3], 2)).a.questions.length, 2);
  const o = run(mk([50], 10, false)).a.questions.map(q => q.text); A.deepEqual(o, o.slice().sort());
});
test('студенттер тізімі: педагог тек өз тестінің студенттерін көреді және өзгертеді', () => {
  const { call, reg, id, T, db } = setup(), T2 = reg('teach2', { role: 'teacher', code: 'CODE' });
  const list = t => call({ action: 'tStudents', token: t }).students.map(s => s.login).sort();
  const mk = (token, groups) => call({ action: 'tSaveTest', token, test: { title: 'Т2', status: 'open', minutes: 10, pass: 50, attempts: 1, groups, sections: [{ id: 's', name: 'С' }], questions: [{ sec: 's', text: 'q', options: ['a', 'b'], correct: [0] }] } }).id;
  reg('mine', { testId: id }); reg('other', { group: 'Б-1' });
  A.deepEqual(list(T), ['mine']); A.deepEqual(list(T2), []);           // тест құрмаған педагогке ешкім көрінбейді
  const act = (token, target) => [['tUpdateStudent', { group: 'Б-1' }], ['tResetPass', { hash: H.sha('n') }], ['tDeleteStudent', {}]].forEach(([action, x]) => A.throws(() => call(Object.assign({ action, token, target }, x)), /табылмады/));
  act(T2, 'mine'); act(T, 'other'); A.equal(db.T.users.length, 4);
  const g = mk(T2, ['б 1']); A.deepEqual(list(T2), ['other']);          // топ жазылуы бөлек болса да
  call({ action: 'tSetStatus', token: T2, id: g, status: 'closed' }); A.deepEqual(list(T2), ['other']);
  const open = mk(T2, []); A.deepEqual(list(T2), ['other']);            // барлық топқа ашық тест бәрін ашып жібермейді
  reg('free', { group: 'В-7', testId: open }); A.deepEqual(list(T2), ['free', 'other']); A.deepEqual(list(T), ['mine']);
  const a = call({ action: 'start', token: call({ action: 'login', login: 'mine', hash: H.sha('mine') }).token, testId: open }).attempt; A.ok(a);
  A.deepEqual(list(T2), ['free', 'mine', 'other']);                     // тестін тапсырған студент
  A.equal(call({ action: 'tUpdateStudent', token: T, target: 'mine', group: 'Б-1' }).visible, true); // осы тестке тіркелген
  A.equal(call({ action: 'tUpdateStudent', token: T2, target: 'other', group: 'Г-9' }).visible, false);
});
test('камера: міндетті режим, келісім, белгілер, фото шектері, қолжетімділік, мерзім', () => {
  const { call, reg, id, T, db } = setup(), S = reg('stud'), S2 = reg('stud2'), T2 = reg('teach2', { role: 'teacher', code: 'CODE' });
  const img = 'data:image/jpeg;base64,AAAA', shot = (token, attemptId, x) => call(Object.assign({ action: 'photo', token, attemptId, kind: 'start', sec: 1, img }, x));
  const mode = camera => { const t = call({ action: 'tTest', token: T, id }).test; call({ action: 'tSaveTest', token: T, test: Object.assign(t, { camera, attempts: 0 }) }); };
  const p0 = call({ action: 'start', token: S, testId: id, cam: 'on' }).attempt; // камерасыз тестте камера қосылмайды
  A.equal(p0.cam, null); A.throws(() => shot(S, p0.id), /табылмады/); call({ action: 'submit', token: S, attemptId: p0.id });
  mode(1); A.equal(call({ action: 'home', token: S }).tests[0].camera, 1);
  A.throws(() => call({ action: 'start', token: S, testId: id }), /камерамен/);
  const p = call({ action: 'start', token: S, testId: id, cam: 'on' }).attempt; A.equal(p.cam.on, 1); A.ok(p.cam.consent);
  A.throws(() => call({ action: 'start', token: S, testId: id }), /камерамен/); // жалғастыруда да керек
  A.ok(shot(S, p.id).ok); A.throws(() => shot(S2, p.id), /табылмады/);
  for (const x of [{ kind: 'x' }, { img: 'data:text/html;base64,AAAA' }, { img: img + '"onerror=' }, { img: 'data:image/jpeg;base64,' + 'A'.repeat(45000) }]) A.throws(() => shot(S, p.id, x), /Фото қате/);
  for (let i = 0; i < 29; i++) shot(S, p.id, { kind: 'random' }); A.equal(shot(S, p.id).ok, false); A.equal(db.T.photos.length, 30);
  call({ action: 'save', token: S, attemptId: p.id, ev: [[5, 'noface'], [9, 'many'], [1, '<b>'], 'x'] }); call({ action: 'save', token: S, attemptId: p.id, ev: [] });
  call({ action: 'submit', token: S, attemptId: p.id });
  A.deepEqual(call({ action: 'tStats', token: T }).attempts.find(a => a.id === p.id).cam.ev, [[5, 'noface'], [9, 'many']]);
  A.equal(call({ action: 'home', token: S }).results[0].percent, 0); // белгі нәтижеге әсер етпейді, тек оқытушыға көрінеді
  A.equal(call({ action: 'tPhotos', token: T, attemptId: p.id }).photos.length, 30);
  A.throws(() => call({ action: 'tPhotos', token: T2, attemptId: p.id }), /табылмады/); A.throws(() => call({ action: 'tPhotos', token: S, attemptId: p.id }), /рұқсат/);
  db.t += Core.GRACE + 1; A.throws(() => shot(S, p.id), /аяқталған/);
  mode(2); const q = call({ action: 'start', token: S2, testId: id }).attempt; A.equal(q.cam.on, 0); A.throws(() => shot(S2, q.id), /табылмады/);
  A.equal(call({ action: 'start', token: S2, testId: id, cam: 'on' }).attempt.cam.on, 1); A.ok(shot(S2, q.id).ok); call({ action: 'submit', token: S2, attemptId: q.id });
  call({ action: 'tDeleteStudent', token: T, target: 'stud2' }); A.equal(db.T.photos.length, 30);
  db.t += Core.PHOTO_DAYS * 864e5; A.equal(call({ action: 'tPhotos', token: call({ action: 'login', login: 'teach', hash: H.sha('teach') }).token, attemptId: p.id }).photos.length, 0);
});
