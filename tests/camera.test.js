const { test } = require('node:test'), A = require('assert'), CamWatch = require('../js/camera.js');
const run = (seq, o) => { const w = CamWatch(o), out = []; seq.forEach((n, i) => { const k = w.step(i + 1, n); if (k) out.push([i + 1, k]); }); return out; };
const x = (n, k) => Array(k).fill(n);
test('бет тану белгілері: қысқа ауытқу саналмайды, ұзағы бір рет белгіленеді', () => {
  A.deepEqual(run(x(1, 100)), []);
  A.deepEqual(run([...x(1, 5), ...x(0, 5), ...x(1, 5), ...x(2, 2), ...x(1, 5)]), []);
  A.deepEqual(run([...x(1, 5), ...x(0, 20), ...x(1, 5)]), [[12, 'noface']]);
  A.deepEqual(run([...x(1, 5), ...x(2, 10)]), [[9, 'many']]);
  A.deepEqual(run([...x(0, 10), 1, ...x(0, 10)]), [[7, 'noface']]);              // бір кадр ғана көрінсе, қайта белгіленбейді
  A.deepEqual(run([...x(0, 10), ...x(1, 5), ...x(0, 10)]).length, 2);             // қайталанса, жаңа белгі
  A.deepEqual(run(x(0, 130)).map(r => r[0]), [7, 67, 127]);                       // ұзақ жоқ болса, минут сайын
  A.deepEqual(run([...x(0, 10), ...x(2, 10)]).map(r => r[1]), ['noface', 'many']);
});
test('телефон: бір кадрдағы қателік саналмайды, көрініп тұрса минут сайын белгі', () => {
  const run = s => { const p = CamWatch.phone(), out = []; s.forEach((h, i) => { if (p(i * 2, h)) out.push(i * 2); }); return out; };
  A.deepEqual(run([0, 1, 0, 0, 1, 0, 0]), []);
  A.deepEqual(run([0, 1, 1, 1, 0]), [4]);
  A.deepEqual(run([1, 0, 1]), [4]);
  A.deepEqual(run([1, 1, 0, 0, 0, 1, 1]), [2, 12]);
  A.deepEqual(run(Array(40).fill(1)), [2, 62]);
});
