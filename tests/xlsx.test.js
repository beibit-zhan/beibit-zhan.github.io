const { test } = require('node:test'), A = require('assert'), X = require('../js/xlsx.js');
const ab = u => u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength);
const H = ['Бөлім', 'Сұрақ', 'A', 'B', 'C', 'D', 'E', 'F', 'Дұрыс жауап', 'Балл'];
const cell = (v, k, i) => v === '' ? '' : typeof v === 'object' ? `<c r="${'ABCDEFGHIJ'[k]}${i}" s="${v.s}"><v>${v.v}</v></c>` : typeof v === 'number' ? `<c r="${'ABCDEFGHIJ'[k]}${i}"><v>${v}</v></c>` : `<c r="${'ABCDEFGHIJ'[k]}${i}" t="inlineStr"><is><t>${v}</t></is></c>`;
const book = rows => ab(X.zip({ 'xl/workbook.xml': '<workbook><sheets><sheet name="a" sheetId="1" r:id="rId1"/></sheets></workbook>', 'xl/_rels/workbook.xml.rels': '<Relationships><Relationship Id="rId1" Target="/xl/s.xml"/></Relationships>',
  'xl/styles.xml': '<cellXfs><xf numFmtId="0"/><xf numFmtId="14"/><xf numFmtId="9"/></cellXfs>', 'xl/s.xml': `<worksheet><sheetData>${[H].concat(rows).map((r, i) => `<row r="${i + 1}">${r.map((v, k) => cell(v, k, i + 1)).join('')}</row>`).join('')}</sheetData></worksheet>` }));
test('бос үлгі: сұрақ жоқ, қате жоқ', async () => { A.deepEqual(await X.read(ab(X.template())), { sections: [], errors: [], count: 0 }); });
test('бөлім жалғасады, бос баған аралығы, бірнеше дұрыс, сан мен пайыз', async () => {
  const r = await X.read(book([['Бір', '2 &lt; 3?', 'иә', '', 'жоқ', '', '', '', 'С', ''], ['', 'q2', 0.1, { s: 2, v: 0.5 }, 7, '', '', '', 'а, C', 3], ['', '', '', '', '', '', '', '', '', ''], ['Екі', 'q3', 'x', 'y', '', '', '', '', 'AB', '']]));
  A.deepEqual(r.errors, []); A.equal(r.count, 3);
  A.deepEqual(r.sections[0].questions, [{ text: '2 < 3?', options: ['иә', 'жоқ'], correct: [1], points: 1 }, { text: 'q2', options: ['0.1', '50%', '7'], correct: [0, 2], points: 3 }]);
  A.deepEqual(r.sections[1], { name: 'Екі', questions: [{ text: 'q3', options: ['x', 'y'], correct: [0, 1], points: 1 }] });
});
test('қателер жол нөмірімен', async () => {
  const q = (a, b, right, p = '') => ['', 'q', a, b, '', '', '', '', right, p];
  const r = await X.read(book([q('x', '', 'A'), q('x', 'y', ''), q('x', 'y', 'C'), q('x', 'y', 'Б'), q({ s: 1, v: 46000 }, 'y', 'A'), q('x', 'y', 'A', '0'), ['', '', 'x', 'y', '', '', '', '', 'A', '']]));
  A.equal(r.errors.length, 7); A.equal(r.sections.length, 0); A.match(r.errors[0], /^2-жол: кемінде екі/); A.match(r.errors[3], /«Б» түсініксіз/); A.match(r.errors[4], /датаға/);
});
test('бөтен файл', async () => { await A.rejects(X.read(new ArrayBuffer(50)), /xlsx файл емес/); await A.rejects(X.read(ab(X.zip({ a: 'b' }))), /Excel кітабы емес/); });
test('үлгіде 5 жауап бағаны бар, F жоқ', () => {
  const s = new TextDecoder().decode(X.template()), head = /<row r="1">(.*?)<\/row>/.exec(s.slice(s.indexOf('ySplit')))[1].replace(/<[^>]*>/g, '|').split('|').filter(Boolean);
  A.deepEqual(head, ['Бөлім', 'Сұрақ', 'A', 'B', 'C', 'D', 'E', 'Дұрыс жауап', 'Балл']);
});
