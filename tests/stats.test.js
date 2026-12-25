const { test } = require('node:test'), A = require('assert'), S = require('../js/stats.js');
const at = (login, group, a, b, x) => Object.assign({ id: login, testId: 't', login, fullname: login, group, status: 'done', finished: '2026', exits: 0, away: 0, reason: '', detail: [['q1', 's1', a, 1], ['q2', 's2', b, 3]] }, x);
const data = { tests: [{ id: 't', title: 'T', pass: 50, sections: [{ id: 's1', name: 'Бір' }, { id: 's2', name: 'Екі' }] }], questions: [{ id: 'q1', text: 'q1' }, { id: 'q2', text: 'q2' }],
  attempts: [at('a', 'А-1', 1, 0), at('b', 'A 1', 1, 3), at('c', 'Б-2', 0, 3, { reason: 'exit' }), at('d', 'Б-2', 0, 0, { status: 'active' })] };
test('сүзгісіз', () => { const r = S.compute(data, {}); A.deepEqual([r.rows.length, r.avg, r.pass, r.stopped], [3, 67, 67, 1]); A.equal(r.groups.length, 2); });
test('бөлім сүзгісі пайызды қайта есептейді', () => { const r = S.compute(data, { sec: 's1' }); A.deepEqual(r.rows.map(x => x.percent).sort(), [0, 100, 100]); A.deepEqual(r.sections.map(s => s.name), ['Бір']); });
test('топ + бөлім', () => { const r = S.compute(data, { group: 'А-1', sec: 's2' }); A.deepEqual([r.rows.length, r.avg], [2, 50]); });
test('CSV формуладан қорғалған', () => { A.match(S.csv([at('=x;"', 'g', 1, 1)], {}), /"'=x;"""/); });
