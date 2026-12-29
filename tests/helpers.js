const crypto = require('crypto');
const Core = require('../js/core.js');
const sha = s => crypto.createHash('sha256').update(s, 'utf8').digest('hex');
exports.sha = sha;
exports.memory = function () {
  const T = { users: [], tests: [], questions: [], attempts: [], photos: [] }; const c = v => JSON.parse(JSON.stringify(v));
  const db = {
    t: 1e12, T, all: t => T[t], insert: (t, o) => { T[t].push(c(o)); }, update: (t, o) => { const k = t === 'users' ? 'login' : 'id'; T[t][T[t].findIndex(x => x[k] === o[k])] = c(o); },
    replaceWhere: (t, p, add) => { T[t] = T[t].filter(x => !p(x)).concat(c(add)); },
    now: () => db.t, uuid: () => crypto.randomUUID(), secret: () => 'sec', teacherCode: () => 'CODE',
    photos: { add: o => { T.photos.push(c(o)); }, count: id => T.photos.filter(p => p.attemptId === id).length, list: id => T.photos.filter(p => p.attemptId === id), remove: f => { T.photos = T.photos.filter(p => !f(p)); } }
  };
  return { db, call: Core.create(db, sha) };
};
exports.scenario = function (call) {
  const reg = (login, x) => call(Object.assign({ action: 'register', login, surname: 'Т', name: login, group: 'А-9-26', hash: sha(login) }, x)).token;
  const T = reg('teach', { role: 'teacher', code: 'CODE' });
  const id = call({ action: 'tSaveTest', token: T, test: { title: 'Т1', status: 'open', minutes: 10, pass: 50, attempts: 1, groups: ['A-9-26'], sections: [{ id: 's1', name: 'Бір' }, { id: 's2', name: 'Екі' }],
    questions: [{ sec: 's1', text: '=1+1', options: ['1/2', '=2', '-3'], correct: [1] }, { sec: 's2', text: 'q2', options: ['a', 'b', 'c'], correct: [0, 2], points: 3 }] } }).id;
  return { reg, T, id };
};
// мәтіні бойынша дұрыс жауаптар
exports.right = (p, map) => p.questions.map(q => q.options.map((o, i) => map.includes(o) ? i : -1).filter(i => i >= 0));
