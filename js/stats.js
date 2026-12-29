// Статистика есебі (бетке тәуелсіз): тест, бөлім, топ сүзгісі
var Stats = (function () {
  const gk = g => (typeof Core !== 'undefined' ? Core : require('./core.js')).groupKey(g);
  const avg = a => a.length ? Math.round(a.reduce((s, x) => s + x, 0) / a.length) : 0;
  // f: { test, sec, group } — бос мән «бәрі». Бөлім таңдалса, пайыз тек сол бөлімнің сұрақтарынан есептеледі
  function compute(data, f) {
    const tests = {}; data.tests.forEach(t => tests[t.id] = t);
    const rows = data.attempts.filter(a => a.status === 'done' && (!f.test || a.testId === f.test) && (!f.group || gk(a.group) === gk(f.group))).map(a => {
      const d = f.sec ? a.detail.filter(x => x[1] === f.sec) : a.detail, t = tests[a.testId];
      const score = d.reduce((s, x) => s + x[2], 0), max = d.reduce((s, x) => s + x[3], 0), percent = max ? Math.round(score / max * 100) : 0;
      return Object.assign({}, a, { title: t.title, d, score, max, percent, passed: percent >= t.pass });
    }).filter(a => a.max || !f.sec).sort((a, b) => a.finished < b.finished ? 1 : -1);
    const by = (key, name) => { const m = new Map(); rows.forEach(r => { const k = key(r); if (!m.has(k)) m.set(k, { name: name(r), p: [], ok: 0 }); const x = m.get(k); x.p.push(r.percent); if (r.passed) x.ok++; }); return [...m.values()].map(x => ({ name: x.name, n: x.p.length, avg: avg(x.p), pass: Math.round(x.ok / x.p.length * 100) })).sort((a, b) => b.avg - a.avg); };
    const sections = [];
    data.tests.filter(t => !f.test || t.id === f.test).forEach(t => t.sections.forEach(s => {
      if (f.sec && s.id !== f.sec) return;
      let g = 0, m = 0; rows.forEach(r => r.d.forEach(x => { if (x[1] === s.id) { g += x[2]; m += x[3]; } }));
      if (m) sections.push({ name: s.name, test: t.title, avg: Math.round(g / m * 100) });
    }));
    const q = {}; rows.forEach(r => r.d.forEach(x => { const y = q[x[0]] = q[x[0]] || { n: 0, ok: 0 }; y.n++; if (x[2]) y.ok++; }));
    const hard = data.questions.filter(x => q[x.id]).map(x => ({ text: x.text, n: q[x.id].n, ok: Math.round(q[x.id].ok / q[x.id].n * 100) })).filter(x => x.ok < 100).sort((a, b) => a.ok - b.ok).slice(0, 10);
    return { rows, students: new Set(rows.map(r => r.login)).size, avg: avg(rows.map(r => r.percent)), pass: rows.length ? Math.round(rows.filter(r => r.passed).length / rows.length * 100) : 0, stopped: rows.filter(r => r.reason === 'exit').length, groups: by(r => gk(r.group), r => r.group), sections, hard };
  }
  // Камера белгілерінің саны; бет тану қосылмағаны күдік емес
  const flags = a => a.cam && a.cam.on ? a.cam.ev.filter(x => !['nomodel', 'nophone'].includes(x[1])).length : 0;
  function csv(rows, reason) {
    const c = v => { v = String(v === undefined || v === null ? '' : v); if (/^[=+\-@\t]/.test(v)) v = "'" + v; return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
    const head = ['Аты-жөні', 'Логин', 'Топ', 'Тест', 'Балл', 'Максимум', 'Пайыз', 'Нәтиже', 'Беттен шығу', 'Сыртта болған (с)', 'Ескерту', 'Аяқталған уақыты', 'Камера белгісі'];
    return '\uFEFF' + [head].concat(rows.map(r => [r.fullname, r.login, r.group, r.title, r.score, r.max, r.percent, r.passed ? 'өтті' : 'өтпеді', r.exits, r.away, reason[r.reason] || '', new Date(r.finished).toLocaleString('ru-RU'), !r.cam ? '' : r.cam.on ? flags(r) : 'камерасыз'])).map(r => r.map(c).join(';')).join('\r\n');
  }
  return { compute, csv, flags };
})();
if (typeof module !== 'undefined') module.exports = Stats;
