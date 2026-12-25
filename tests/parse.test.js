const { test } = require('node:test'), A = require('assert'), P = require('../js/parse.js');
test('+/- пішімі, бөлімдер, көп жолды сұрақ', () => {
  const r = P('# Алгебра\n1. 2-5 нешеге\nтең?\n- 3\n+ -3\n\n2) Жұп сандар\n+2\n+4\n-5\n# Геометрия\nҮшбұрыш?\n+ 3 бұрыш\n- 4 бұрыш');
  A.deepEqual(r.errors, []); A.deepEqual(r.sections.map(s => [s.name, s.questions.length]), [['Алгебра', 2], ['Геометрия', 1]]);
  A.deepEqual(r.sections[0].questions[0], { text: '2-5 нешеге\nтең?', options: ['3', '-3'], correct: [1] });
  A.deepEqual(r.sections[0].questions[1].correct, [0, 1]);
});
test('A) пішімі: *, «Жауабы:», кирилл әріптер', () => {
  const r = P('1. Бір\nA) x\n*B) y\n2. Екі\nА) x\nВ) y\nС) z\nЖауабы: В, C');
  A.deepEqual(r.errors, []); A.deepEqual(r.sections[0].questions.map(q => q.correct), [[1], [1, 2]]);
});
test('қателер', () => { A.equal(P('1. Бір\n- a\n- b\n2. Екі\n+ a').errors.length, 2); A.equal(P('').sections.length, 0); });
