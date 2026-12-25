// Мәтіннен сұрақ оқу. Пішімі:
//   # Бөлім атауы
//   1. Сұрақ мәтіні
//   + дұрыс жауап        (немесе  *A) жауап,  немесе соңында «Жауабы: B»)
//   - бұрыс жауап        (немесе  B) жауап)
// → { sections: [{ name, questions: [{ text, options, correct }] }], errors: [] }
var parseQuestions = (function () {
  const LAT = 'ABCEHKMOPTX', CYR = 'АВСЕНКМОРТХ';
  const L = c => { c = c.toUpperCase(); const i = CYR.indexOf(c); return i < 0 ? c : LAT[i]; };
  return function (src) {
    const sections = [], errors = []; let sec = null, q = null, n = 0;
    const flush = () => {
      if (!q) return; n++;
      const name = n + '-сұрақ («' + q.text.slice(0, 40) + '»): ';
      if (q.options.length < 2) errors.push(name + 'кемінде екі жауап керек');
      else if (!q.correct.length) errors.push(name + 'дұрыс жауап белгіленбеген');
      if (!sec) sections.push(sec = { name: '', questions: [] });
      sec.questions.push({ text: q.text, options: q.options, correct: q.correct }); q = null;
    };
    String(src || '').replace(/^\uFEFF/, '').split(/\r?\n/).forEach(line => {
      const s = line.trim(); let m;
      if (!s) return;
      if ((m = /^#+\s*(.+)$/.exec(s))) { flush(); sections.push(sec = { name: m[1], questions: [] }); return; }
      if (q && q.options.length && (m = /^(?:дұрыс\s+)?(?:жауап|жауабы|ответ|answer)\s*[:\-–]\s*(.+)$/i.exec(s))) {
        m[1].split(/[\s,;]+/).forEach(c => { const i = q.letters.indexOf(L(c.replace(/[).]/g, ''))); if (i >= 0 && !q.correct.includes(i)) q.correct.push(i); });
        return;
      }
      // «-5 градуста...» сияқты сұрақ басталуы мүмкін емес: сұрақ әлі жоқ болса, жауап деп саналмайды
      if (q && (m = /^([+*\-–—])\s*(.+)$/.exec(s))) {
        const ok = m[1] === '+' || m[1] === '*', r = /^(\p{L})[).]\s*(.+)$/u.exec(m[2]);
        if (ok) q.correct.push(q.options.length);
        q.options.push(r ? r[2] : m[2]); q.letters.push(r ? L(r[1]) : ''); return;
      }
      if (q && (m = /^(\p{L})[).]\s*(.+)$/u.exec(s))) { q.options.push(m[2]); q.letters.push(L(m[1])); return; }
      if (q && !q.options.length && !/^\d+[.)]\s/.test(s)) { q.text += '\n' + s; return; }
      flush(); q = { text: s.replace(/^\d+[.)]\s*/, ''), options: [], letters: [], correct: [] };
    });
    flush();
    return { sections: sections.filter(x => x.questions.length), errors };
  };
})();
if (typeof module !== 'undefined') module.exports = parseQuestions;
