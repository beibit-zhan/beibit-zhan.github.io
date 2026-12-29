/**
 * Тест платформасы — Google Sheets сервері. Әзірлеуші: Худабай Бейбітжан
 * Орнату: README.md. Бұл файлды tools/build.js жинайды, қолмен өзгертпеңіз.
 */
// Шағын SHA-256 (құпия сөзді ашық күйде сақтамау үшін)
var sha256 = (function () {
  function sha256(ascii) {
    function rr(v, a) { return (v >>> a) | (v << (32 - a)); }
    var mp = Math.pow, maxWord = mp(2, 32), result = '', words = [], i, j;
    var bitLen = ascii.length * 8;
    var hash = [], k = [], primeCounter = 0, isComposite = {};
    for (var c = 2; primeCounter < 64; c++) {
      if (!isComposite[c]) {
        for (i = 0; i < 313; i += c) isComposite[i] = c;
        hash[primeCounter] = (mp(c, .5) * maxWord) | 0;
        k[primeCounter++] = (mp(c, 1 / 3) * maxWord) | 0;
      }
    }
    hash = hash.slice(0, 8);
    ascii += '\x80';
    while (ascii.length % 64 - 56) ascii += '\x00';
    for (i = 0; i < ascii.length; i++) {
      j = ascii.charCodeAt(i);
      words[i >> 2] |= j << ((3 - i) % 4) * 8;
    }
    words[words.length] = ((bitLen / maxWord) | 0);
    words[words.length] = (bitLen);
    for (j = 0; j < words.length;) {
      var w = words.slice(j, j += 16), oldHash = hash;
      hash = hash.slice(0, 8);
      for (i = 0; i < 64; i++) {
        var w15 = w[i - 15], w2 = w[i - 2], a = hash[0], e = hash[4];
        var temp1 = hash[7] + (rr(e, 6) ^ rr(e, 11) ^ rr(e, 25)) + ((e & hash[5]) ^ ((~e) & hash[6])) + k[i] +
          (w[i] = (i < 16) ? w[i] : (w[i - 16] + (rr(w15, 7) ^ rr(w15, 18) ^ (w15 >>> 3)) + w[i - 7] + (rr(w2, 17) ^ rr(w2, 19) ^ (w2 >>> 10))) | 0);
        var temp2 = (rr(a, 2) ^ rr(a, 13) ^ rr(a, 22)) + ((a & hash[1]) ^ (a & hash[2]) ^ (hash[1] & hash[2]));
        hash = [(temp1 + temp2) | 0].concat(hash);
        hash[4] = (hash[4] + temp1) | 0;
      }
      for (i = 0; i < 8; i++) hash[i] = (hash[i] + oldHash[i]) | 0;
    }
    for (i = 0; i < 8; i++) for (j = 3; j + 1; j--) {
      var b = (hash[i] >> (j * 8)) & 255;
      result += ((b < 16) ? 0 : '') + b.toString(16);
    }
    return result;
  }
  return function (str) { return sha256(unescape(encodeURIComponent(str))); };
})();
if (typeof module !== 'undefined') module.exports = sha256;

// =====================================================================
//  Тест платформасының сервер логикасы.
//  Дәл осы код Apps Script-те (Code.gs), демо режимде браузерде және Node тесттерінде жүреді.
//  Сақтау қабаты (db): all, insert, update, replaceWhere, now, uuid, secret, teacherCode,
//  photos: { add, count, list, remove } — камера фотолары бөлек файлда
// =====================================================================
var Core = (function () {
  const MAX_EXITS = 2;          // осынша рет шықса, тест аяқталады
  const GRACE = 120000;         // уақыт біткен соң жауап қабылданатын қосымша мерзім (баяу желі)
  const TOKEN_DAYS = 30;
  const PHOTO_DAYS = 30, MAX_PHOTOS = 30, MAX_PHOTO = 45000; // сақтау мерзімі; бір талпыныстағы саны; таңба (Sheets ұяшығы 50 000)
  const CAM_EVENTS = ['noface', 'many', 'phone', 'off', 'nomodel', 'nophone'], CAM_PHOTOS = ['start', 'random', 'exit'].concat(CAM_EVENTS);

  // s — мәтін, n — сан, j — JSON
  const SCHEMA = {
    users: { sheet: 'Пайдаланушылар', cols: { login: 's', role: 's', surname: 's', name: 's', group: 's', created: 's', lastSeen: 's', salt: 's', hash: 's', testId: 's' } },
    tests: { sheet: 'Тесттер', cols: { id: 's', owner: 's', title: 's', status: 's', minutes: 'n', pass: 'n', attempts: 'n', shuffle: 'n', groups: 'j', sections: 'j', created: 's', updated: 's', pick: 'n', camera: 'n' } },
    questions: { sheet: 'Сұрақтар', cols: { id: 's', testId: 's', sec: 's', text: 's', options: 'j', correct: 'j', points: 'n' } },
    attempts: { sheet: 'Нәтижелер', cols: { id: 's', testId: 's', login: 's', fullname: 's', group: 's', started: 's', endsAt: 's', finished: 's', status: 's', reason: 's', exits: 'n', away: 'n', score: 'n', max: 'n', percent: 'n', passed: 'n', order: 'j', answers: 'j', detail: 'j', extra: 'n', cam: 'j' } } // жаңа баған тек соңына қосылады
  };

  const LAT = 'ABCEHKMOPTXYI', CYR = 'АВСЕНКМОРТХУІ';
  // «A-9-26», «А 9-26», «а9–26» → бір кілт
  function groupKey(g) {
    return String(g || '').toUpperCase().replace(/[^\p{L}\d]/gu, '').replace(/[A-Z]/g, c => { const i = LAT.indexOf(c); return i < 0 ? c : CYR[i]; });
  }

  const fail = m => { throw new Error(m); };
  const text = (v, max) => String(v === undefined || v === null ? '' : v).trim().slice(0, max);
  const int = (v, lo, hi, def) => { const n = Math.round(Number(v)); return isFinite(n) && v !== '' && v !== null ? Math.min(hi, Math.max(lo, n)) : def; };
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  const iso = ms => new Date(ms).toISOString();

  function create(db, sha256) {
    const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
    const range = n => Array.from({ length: n }, (_, i) => i);
    const find = (t, f) => db.all(t).find(f);
    const byLogin = l => find('users', u => u.login === l);
    const normLogin = l => text(l, 40).toLowerCase();
    const pub = u => ({ login: u.login, role: u.role, surname: u.surname, name: u.name, group: u.group });

    // ---------- кіру ----------
    const sign = (u, exp) => { const s = db.secret(); return sha256([s, u.login, exp, u.hash, s].join('|')); };
    function session(u) {
      const exp = db.now() + TOKEN_DAYS * 864e5;
      return { user: pub(u), token: [u.login, exp, sign(u, exp)].join('.') };
    }
    function auth(d, role) {
      const p = String(d.token || '').split('.');
      const u = p.length === 3 && Number(p[1]) > db.now() ? byLogin(p[0]) : null;
      if (!u || sign(u, p[1]) !== p[2]) fail('Сессия аяқталды. Қайта кіріңіз.');
      if (role && u.role !== role) fail('Бұл әрекетке рұқсат жоқ.');
      return u;
    }
    function setPass(u, hash) {
      if (!/^[0-9a-f]{64}$/.test(hash || '')) fail('Құпиясөз қате.');
      u.salt = db.uuid(); u.hash = sha256(u.salt + '|' + hash);
    }
    // Оқытушы тестке енгізген немесе бұрын тіркелген топ болса, сол жазылуын алады
    function canonGroup(g) {
      g = text(g, 30).toUpperCase().replace(/\s+/g, '');
      const k = groupKey(g);
      if (!k) fail('Топты жазыңыз.');
      const named = db.all('tests').flatMap(t => t.groups).find(x => groupKey(x) === k);
      if (named) return named;
      const same = find('users', u => u.role === 'student' && groupKey(u.group) === k);
      return same ? same.group : g;
    }

    // Тіркелу беті үшін: ашық тесттердің атауы мен топтары (кірусіз көрінеді)
    function catalog() {
      return { tests: db.all('tests').filter(t => t.status === 'open').map(t => ({ id: t.id, title: t.title, groups: t.groups })).reverse() };
    }
    function register(d) {
      const login = normLogin(d.login), role = d.role === 'teacher' ? 'teacher' : 'student';
      const surname = text(d.surname, 40), name = text(d.name, 40);
      if (!surname || !name) fail('Тегіңіз бен атыңызды жазыңыз.');
      if (!/^[\p{L}\d_-]{3,30}$/u.test(login)) fail('Логин 3–30 таңба болсын: әріп, цифр, _ немесе -.');
      if (role === 'teacher') {
        const code = String(db.teacherCode() || '').trim();
        if (!code || text(d.code, 60) !== code) fail('Шақыру коды қате.');
      }
      if (role === 'student' && d.testId) {
        const t = find('tests', x => x.id === d.testId);
        if (!t || !allowed(t, { group: d.group })) fail('Бұл тест немесе топ енді ашық емес. Бетті жаңартып, қайта таңдаңыз.');
      }
      if (byLogin(login)) fail('Бұл логин бос емес. Басқасын таңдаңыз.');
      const u = { login, role, surname, name, group: role === 'student' ? canonGroup(d.group) : '', created: iso(db.now()), lastSeen: iso(db.now()), testId: role === 'student' ? text(d.testId, 40) : '' };
      setPass(u, d.hash);
      db.insert('users', u);
      return session(u);
    }
    function login(d) {
      const u = byLogin(normLogin(d.login));
      if (!u || sha256(u.salt + '|' + d.hash) !== u.hash) fail('Логин немесе құпиясөз қате.');
      u.lastSeen = iso(db.now()); db.update('users', u);
      return session(u);
    }
    function changePass(d) {
      const u = auth(d);
      if (sha256(u.salt + '|' + d.old) !== u.hash) fail('Қазіргі құпиясөз қате.');
      setPass(u, d.hash); db.update('users', u);
      return session(u);
    }

    // ---------- бағалау ----------
    const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x));
    function cleanAnswers(ans, order) {
      ans = Array.isArray(ans) ? ans : [];
      return order.map(([, perm], i) => Array.from(new Set(Array.isArray(ans[i]) ? ans[i] : [])).filter(k => Number.isInteger(k) && k >= 0 && k < perm.length));
    }
    function finish(a, reason, qs, test) {
      qs = qs || db.all('questions'); test = test || find('tests', t => t.id === a.testId);
      const map = {}; qs.forEach(q => { if (q.testId === a.testId) map[q.id] = q; });
      a.detail = [];
      a.order.forEach(([qid, perm], i) => {
        const q = map[qid]; if (!q) return;
        const ok = sameSet((a.answers[i] || []).map(k => perm[k]), q.correct);
        a.detail.push([qid, q.sec, ok ? q.points : 0, q.points]);
      });
      a.score = a.detail.reduce((s, x) => s + x[2], 0);
      a.max = a.detail.reduce((s, x) => s + x[3], 0);
      a.percent = pct(a.score, a.max);
      a.passed = a.percent >= (test ? test.pass : 0) ? 1 : 0;
      a.status = 'done'; a.reason = reason || '';
      a.finished = iso(Math.min(db.now(), Date.parse(a.endsAt) + GRACE));
      db.update('attempts', a);
      return a;
    }
    const expired = (a, grace) => db.now() > Date.parse(a.endsAt) + (grace || 0);
    // Студент қайтып келмеген, уақыты өткен талпыныстарды жабады
    function sweep(list) { list.forEach(a => { if (a.status === 'active' && expired(a, GRACE)) finish(a, 'time'); }); return list; }

    function result(a, test) {
      const secs = (test ? test.sections : []).map(s => {
        const r = a.detail.filter(x => x[1] === s.id);
        return { name: s.name, score: r.reduce((n, x) => n + x[2], 0), max: r.reduce((n, x) => n + x[3], 0) };
      }).filter(s => s.max);
      return { id: a.id, testId: a.testId, title: test ? test.title : '', finished: a.finished, score: a.score, max: a.max, percent: a.percent, passed: !!a.passed, reason: a.reason, exits: a.exits, sections: secs };
    }

    // Оқытушы қайта тапсыруға рұқсат берген (extra) нәтиже талпыныс санына кірмейді
    const used = list => list.filter(a => !a.extra).length;

    // Банктен берілетін сұрақ саны (pick: 0 — барлығы)
    const given = (t, total) => t.pick ? Math.min(t.pick, total) : total;
    // n сұрақты бөлімдерге көлеміне қарай бөледі; сан жетсе, әр бөлімнен кемінде біреу
    function quotas(sizes, n) {
      const q = sizes.map(() => 0); let left = Math.min(n, sizes.reduce((s, x) => s + x, 0));
      if (left >= sizes.filter(Boolean).length) sizes.forEach((s, i) => { if (s) { q[i] = 1; left--; } });
      while (left-- > 0) {
        let best = -1; sizes.forEach((s, i) => { if (q[i] < s && (best < 0 || (q[i] + 0.5) / s < (q[best] + 0.5) / sizes[best])) best = i; });
        q[best]++;
      }
      return q;
    }

    // ---------- студент ----------
    const allowed = (t, u) => t.status === 'open' && (!t.groups.length || t.groups.some(g => groupKey(g) === groupKey(u.group)));
    function home(d) {
      const u = auth(d, 'student'), tests = db.all('tests'), qs = db.all('questions');
      const mine = sweep(db.all('attempts').filter(a => a.login === u.login));
      return {
        user: pub(u),
        tests: tests.filter(t => allowed(t, u)).map(t => ({
          id: t.id, title: t.title, minutes: t.minutes, pass: t.pass, attempts: t.attempts, camera: t.camera,
          sections: t.sections.map(s => s.name), count: given(t, qs.filter(q => q.testId === t.id).length),
          used: used(mine.filter(a => a.testId === t.id)), active: mine.some(a => a.testId === t.id && a.status === 'active')
        })),
        results: mine.filter(a => a.status === 'done').map(a => result(a, tests.find(t => t.id === a.testId))).reverse()
      };
    }
    function paper(a, test, qs) {
      const map = {}; qs.forEach(q => map[q.id] = q);
      const secName = {}; test.sections.forEach(s => secName[s.id] = s.name);
      return {
        id: a.id, title: test.title, maxExits: MAX_EXITS, exits: a.exits, away: a.away, left: Math.max(0, Date.parse(a.endsAt) - db.now()), elapsed: Math.max(0, Math.round((db.now() - Date.parse(a.started)) / 1000)), cam: a.cam, answers: a.answers,
        questions: a.order.map(([id, perm]) => { const q = map[id]; return { section: secName[q.sec] || '', text: q.text, multi: q.correct.length > 1, options: perm.map(k => q.options[k]) }; })
      };
    }
    // camera: 0 — қолданылмайды, 1 — міндетті, 2 — болса қосылады
    function needCam(test, d) {
      const on = d.cam === 'on';
      if (test.camera === 1 && !on) fail('Бұл тест камерамен тапсырылады. Камераны қосып, бетті жаңартып, қайта бастаңыз.');
      return !!test.camera && on;
    }
    // Камера белгілері: [басталғаннан бергі секунд, түрі]. Тізім тек ұзарады, өшірілмейді
    function cleanEvents(ev) {
      return ev.filter(x => Array.isArray(x) && CAM_EVENTS.includes(x[1])).slice(0, 60).map(x => [int(x[0], 0, 99999, 0), x[1]]);
    }
    function photo(d) {
      const u = auth(d, 'student'), a = find('attempts', x => x.id === d.attemptId && x.login === u.login);
      if (!a || !a.cam || !a.cam.on) fail('Талпыныс табылмады.');
      if (a.status !== 'active' && db.now() > Date.parse(a.finished) + GRACE) fail('Тест аяқталған.');
      const img = String(d.img || '');
      if (!CAM_PHOTOS.includes(d.kind) || img.length > MAX_PHOTO || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(img)) fail('Фото қате.');
      if (db.photos.count(a.id) >= MAX_PHOTOS) return { ok: false };
      db.photos.add({ attemptId: a.id, at: db.now(), sec: int(d.sec, 0, 99999, 0), kind: d.kind, img });
      return { ok: true };
    }
    function start(d) {
      const u = auth(d, 'student'), test = find('tests', t => t.id === d.testId);
      if (!test) fail('Тест табылмады.');
      const qs = db.all('questions').filter(q => q.testId === test.id);
      const mine = sweep(db.all('attempts').filter(a => a.login === u.login && a.testId === test.id));
      const live = mine.find(a => a.status === 'active');
      if (live) {
        if (expired(live)) return { result: result(finish(live, 'time'), test) };
        if (needCam(test, d) && live.cam && !live.cam.on) { live.cam.on = 1; live.cam.consent = iso(db.now()); db.update('attempts', live); }
        return { attempt: paper(live, test, qs) };
      }
      if (!allowed(test, u)) fail('Бұл тест сізге ашық емес.');
      if (test.attempts && used(mine) >= test.attempts) fail('Талпыныс саны таусылды.');
      if (!qs.length) fail('Тестте сұрақ жоқ.');
      const camOn = needCam(test, d);
      // Бөлімдер ретімен, бөлім ішінде сұрақтар мен жауаптар араласады
      const mix = test.shuffle ? shuffle : (x => x);
      const order = [];
      const bank = test.sections.map(s => qs.filter(q => q.sec === s.id)), quota = quotas(bank.map(b => b.length), given(test, qs.length));
      bank.forEach((b, i) => {
        const chosen = new Set(shuffle(b).slice(0, quota[i])); // таңдау әрқашан кездейсоқ, реті баптауға қарай
        mix(b.filter(q => chosen.has(q))).forEach(q => order.push([q.id, mix(range(q.options.length))]));
      });
      const now = db.now();
      const a = {
        id: db.uuid(), testId: test.id, login: u.login, fullname: u.surname + ' ' + u.name, group: u.group,
        started: iso(now), endsAt: iso(now + test.minutes * 60000), finished: '', status: 'active', reason: '',
        exits: 0, away: 0, score: 0, max: 0, percent: 0, passed: 0, order, answers: order.map(() => []), detail: [], extra: 0,
        cam: test.camera ? { on: camOn ? 1 : 0, consent: camOn ? iso(now) : '', ev: [] } : null
      };
      db.insert('attempts', a);
      return { attempt: paper(a, test, qs) };
    }
    function take(d) {
      const u = auth(d, 'student'), a = find('attempts', x => x.id === d.attemptId && x.login === u.login);
      if (!a) fail('Талпыныс табылмады.');
      if (a.status === 'active') {
        a.exits = Math.max(a.exits, int(d.exits, 0, 99, 0));
        a.away = Math.max(a.away, int(d.away, 0, 99999, 0));
        if (a.cam && Array.isArray(d.ev)) { const ev = cleanEvents(d.ev); if (ev.length > a.cam.ev.length) a.cam.ev = ev; }
        if (!expired(a, GRACE) && Array.isArray(d.answers)) a.answers = cleanAnswers(d.answers, a.order);
      }
      return a;
    }
    const done = a => ({ result: result(a, find('tests', t => t.id === a.testId)) });
    function save(d) {
      const a = take(d);
      if (a.status !== 'active') return done(a);
      if (a.exits >= MAX_EXITS) return done(finish(a, 'exit'));
      if (expired(a, GRACE)) return done(finish(a, 'time'));
      db.update('attempts', a);
      return { ok: true };
    }
    function submit(d) {
      const a = take(d);
      if (a.status !== 'active') return done(a);   // қайталап жіберу жаңа нәтиже жасамайды
      return done(finish(a, a.exits >= MAX_EXITS ? 'exit' : expired(a) ? 'time' : ''));
    }

    // ---------- оқытушы: тесттер ----------
    function own(d) {
      const u = auth(d, 'teacher'), t = find('tests', x => x.id === d.id && x.owner === u.login);
      if (!t) fail('Тест табылмады.');
      return t;
    }
    const groupsOf = () => Array.from(new Set(db.all('users').filter(u => u.role === 'student').map(u => u.group))).sort();
    function tTests(d) {
      const u = auth(d, 'teacher'), qs = db.all('questions'), at = db.all('attempts');
      return {
        user: pub(u), groups: groupsOf(), photos: true, phone: true, // photos, phone: сервер камераны, телефон белгісін қолдайды
        tests: db.all('tests').filter(t => t.owner === u.login).map(t => ({
          id: t.id, title: t.title, status: t.status, minutes: t.minutes, pass: t.pass, pick: t.pick, camera: t.camera, groups: t.groups, sections: t.sections.length,
          count: qs.filter(q => q.testId === t.id).length, attempts: at.filter(a => a.testId === t.id).length
        })).reverse()
      };
    }
    function tTest(d) {
      const t = own(d);
      return { test: { id: t.id, title: t.title, status: t.status, minutes: t.minutes, pass: t.pass, attempts: t.attempts, pick: t.pick, camera: t.camera, shuffle: !!t.shuffle, groups: t.groups, sections: t.sections, questions: db.all('questions').filter(q => q.testId === t.id).map(q => ({ id: q.id, sec: q.sec, text: q.text, options: q.options, correct: q.correct, points: q.points })) }, groups: groupsOf() };
    }
    function noLive(id) {
      if (sweep(db.all('attempts').filter(a => a.testId === id)).some(a => a.status === 'active')) fail('Қазір осы тестті тапсырып жатқан студент бар. Олар аяқтаған соң өзгертіңіз.');
    }
    function tSaveTest(d) {
      const u = auth(d, 'teacher'), x = d.test || {};
      const old = x.id ? own({ token: d.token, id: x.id }) : null;
      if (old) noLive(old.id);
      const title = text(x.title, 150); if (!title) fail('Тест атауын жазыңыз.');
      const sections = (x.sections || []).map((s, i) => ({ id: text(s.id, 40) || db.uuid(), name: text(s.name, 100) || (i + 1) + '-бөлім' }));
      if (!sections.length) fail('Кемінде бір бөлім керек.');
      const id = old ? old.id : db.uuid();
      const known = old ? new Set(db.all('questions').filter(q => q.testId === id).map(q => q.id)) : new Set();
      const qs = (x.questions || []).map((q, i) => {
        const at = (i + 1) + '-сұрақ: ';
        const t = text(q.text, 3000); if (!t) fail(at + 'мәтіні бос.');
        const raw = q.options || [], options = [], correct = [];
        raw.forEach((o, k) => { const v = text(o, 1000); if (v) { if ((q.correct || []).includes(k)) correct.push(options.length); options.push(v); } });
        if (options.length < 2) fail(at + 'кемінде екі жауап керек.');
        if (!correct.length) fail(at + 'дұрыс жауап белгіленбеген.');
        if (!sections.some(s => s.id === q.sec)) fail(at + 'бөлімі табылмады.');
        const keep = known.delete(q.id);
        return { id: keep ? q.id : db.uuid(), testId: id, sec: q.sec, text: t, options, correct, points: int(q.points, 1, 100, 1) };
      });
      const status = ['draft', 'open', 'closed'].includes(x.status) ? x.status : 'draft';
      if (status === 'open' && !qs.length) fail('Сұрақсыз тестті ашуға болмайды.');
      const groups = []; (x.groups || []).forEach(g => { g = text(g, 30).toUpperCase(); if (groupKey(g) && !groups.some(y => groupKey(y) === groupKey(g))) groups.push(g); });
      const row = Object.assign(old || { id, owner: u.login, created: iso(db.now()) }, {
        title, status, minutes: int(x.minutes, 1, 300, 20), pass: int(x.pass, 0, 100, 50), attempts: int(x.attempts, 0, 50, 1), pick: int(x.pick, 0, 1000, 0), camera: int(x.camera, 0, 2, 0),
        shuffle: x.shuffle === false ? 0 : 1, groups, sections, updated: iso(db.now())
      });
      if (row.camera) db.photos.count(id); // фото файлы студенттер кірмей тұрып жасалады
      db.replaceWhere('questions', q => q.testId === id, qs);
      if (old) db.update('tests', row); else db.insert('tests', row);
      return { id };
    }
    function tSetStatus(d) {
      const t = own(d);
      if (!['draft', 'open', 'closed'].includes(d.status)) fail('Күйі қате.');
      if (d.status === 'open' && !db.all('questions').some(q => q.testId === t.id)) fail('Сұрақсыз тестті ашуға болмайды.');
      t.status = d.status; db.update('tests', t);
      return { ok: true };
    }
    // Нәтижемен бірге оның фотолары да өшеді
    function dropPhotos(pred) {
      const ids = new Set(db.all('attempts').filter(a => a.cam && a.cam.on && pred(a)).map(a => a.id));
      if (ids.size) db.photos.remove(p => ids.has(p.attemptId));
    }
    function tDeleteTest(d) {
      const t = own(d); noLive(t.id);
      dropPhotos(a => a.testId === t.id);
      db.replaceWhere('questions', q => q.testId === t.id, []);
      db.replaceWhere('attempts', a => a.testId === t.id, []);
      db.replaceWhere('tests', x => x.id === t.id, []);
      return { ok: true };
    }

    // ---------- оқытушы: статистика, студенттер ----------
    function tStats(d) {
      const u = auth(d, 'teacher'), tests = db.all('tests').filter(t => t.owner === u.login), ids = new Set(tests.map(t => t.id));
      const users = {}; db.all('users').forEach(x => users[x.login] = x);
      return {
        tests: tests.map(t => ({ id: t.id, title: t.title, pass: t.pass, sections: t.sections, attempts: t.attempts, status: t.status })),
        questions: db.all('questions').filter(q => ids.has(q.testId)).map(q => ({ id: q.id, testId: q.testId, sec: q.sec, text: q.text })),
        attempts: sweep(db.all('attempts').filter(a => ids.has(a.testId))).map(a => {
          const x = users[a.login]; // студенттің қазіргі аты мен тобы
          return { id: a.id, testId: a.testId, login: a.login, fullname: x ? x.surname + ' ' + x.name : a.fullname, group: x ? x.group : a.group, started: a.started, finished: a.finished, status: a.status, reason: a.reason, exits: a.exits, away: a.away, detail: a.detail, extra: !!a.extra, cam: a.cam };
        })
      };
    }
    function ownAttempt(d) {
      const u = auth(d, 'teacher'), a = find('attempts', x => x.id === d.attemptId);
      if (!a || !find('tests', t => t.id === a.testId && t.owner === u.login)) fail('Нәтиже табылмады.');
      return a;
    }
    // Нәтиже сақталады, бірақ студентке тағы бір талпыныс беріледі (allow: false — рұқсатты қайтару)
    function tAllowRetake(d) {
      const a = ownAttempt(d);
      if (a.status !== 'done') fail('Студент тестті әлі аяқтаған жоқ.');
      a.extra = d.allow === false ? 0 : 1; db.update('attempts', a);
      return { ok: true };
    }
    function tDeleteAttempt(d) {
      const a = ownAttempt(d);
      dropPhotos(x => x.id === a.id);
      db.replaceWhere('attempts', x => x.id === a.id, []);
      return { ok: true };
    }
    // Педагогтің студенттері: тобы оның тестіне қосылған, оның тестін таңдап тіркелген немесе тапсырған
    function mineOnly(u) {
      const tests = db.all('tests').filter(t => t.owner === u.login), ids = new Set(tests.map(t => t.id));
      const groups = new Set(tests.flatMap(t => t.groups).map(groupKey));
      const took = new Set(db.all('attempts').filter(a => ids.has(a.testId)).map(a => a.login));
      return s => s.role === 'student' && (groups.has(groupKey(s.group)) || ids.has(s.testId) || took.has(s.login));
    }
    function tPhotos(d) {
      const a = ownAttempt(d);
      return { photos: a.cam && a.cam.on ? db.photos.list(a.id).filter(p => p.at >= db.now() - PHOTO_DAYS * 864e5).map(p => ({ sec: p.sec, kind: p.kind, img: p.img })) : [] };
    }
    function tStudents(d) {
      return { mine: true, students: db.all('users').filter(mineOnly(auth(d, 'teacher'))).map(u => Object.assign(pub(u), { created: u.created, lastSeen: u.lastSeen })) };
    }
    function student(d) {
      const mine = mineOnly(auth(d, 'teacher'));
      return find('users', u => u.login === d.target && mine(u)) || fail('Студент табылмады.');
    }
    function tUpdateStudent(d) {
      const s = student(d);
      s.surname = text(d.surname, 40) || s.surname; s.name = text(d.name, 40) || s.name;
      if (groupKey(d.group) !== groupKey(s.group)) s.group = canonGroup(d.group);
      db.update('users', s); return { ok: true, visible: mineOnly(auth(d, 'teacher'))(s) };
    }
    function tResetPass(d) { const s = student(d); setPass(s, d.hash); db.update('users', s); return { ok: true }; }
    function tDeleteStudent(d) { const s = student(d); dropPhotos(a => a.login === s.login); db.replaceWhere('users', u => u.login === s.login, []); return { ok: true }; }

    const actions = { catalog, register, login, changePass, home, start, photo, save, submit, tTests, tTest, tSaveTest, tSetStatus, tDeleteTest, tStats, tAllowRetake, tPhotos, tDeleteAttempt, tStudents, tUpdateStudent, tResetPass, tDeleteStudent };
    return function handle(d) {
      if (!d || !Object.prototype.hasOwnProperty.call(actions, d.action)) fail('Белгісіз әрекет.');
      return actions[d.action](d);
    };
  }

  return { create, groupKey, SCHEMA, MAX_EXITS, GRACE, PHOTO_DAYS };
})();
if (typeof module !== 'undefined') module.exports = Core;

/** Google Sheets сақтау қабаты */
const ZW = '\u200B'; // формулаға айналмауы үшін =, +, -, @ алдына қойылады

function doGet() { return json_({ ok: true, service: 'Тест платформасы' }); }

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    const d = JSON.parse(e.postData.contents);
    if (d.action !== 'photo') lock.waitLock(30000); // фото тек соңына қосылады, сондықтан жауап сақтауды күттірмейді
    const out = Core.create(db_(), sha256)(d);
    if (d.action !== 'photo') purge_();
    return json_(out);
  } catch (err) {
    return json_({ error: String(err.message || err) });
  } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** Бір рет қолмен іске қосыңыз: парақтар мен оқытушының шақыру коды жасалады */
function setup() {
  Object.keys(Core.SCHEMA).forEach(sheet_);
  photoSheet_(true);
  Logger.log('Оқытушының шақыру коды: ' + teacherCode_());
}

function teacherCode_() {
  const ss = SpreadsheetApp.getActive(); let sh = ss.getSheetByName('Баптау');
  if (!sh) {
    sh = ss.insertSheet('Баптау');
    sh.getRange(1, 1, 1, 2).setNumberFormats([['@', '@']]).setValues([['Оқытушының шақыру коды', Utilities.getUuid().slice(0, 8)]]);
  }
  return String(sh.getRange(1, 2).getValue());
}
function secret_() {
  const p = PropertiesService.getScriptProperties(); let s = p.getProperty('SECRET');
  if (!s) { s = Utilities.getUuid() + Utilities.getUuid(); p.setProperty('SECRET', s); }
  return s;
}
function sheet_(t) {
  const ss = SpreadsheetApp.getActive(), sc = Core.SCHEMA[t], cols = Object.keys(sc.cols);
  let sh = ss.getSheetByName(sc.sheet);
  if (!sh) {
    sh = ss.insertSheet(sc.sheet);
    sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold');
    sh.setFrozenRows(1);
  }
  return sh;
}

/** Фотолар бөлек кестеде: оны тек платформа иесі аша алады. Бағандары: attemptId, at (мс), sec, kind, img */
function photoSheet_(renew) {
  const p = PropertiesService.getScriptProperties(), id = p.getProperty('PHOTOS');
  // Файл біржола өшірілсе, setup() қайта іске қосылғанда ғана жаңасы жасалады: уақытша қатеде фотолар жоғалмайды
  if (id) { try { return SpreadsheetApp.openById(id).getSheets()[0]; } catch (err) { if (!renew) throw new Error('Фото файлы ашылмады.'); } }
  const ss = SpreadsheetApp.create('Тест платформасы: фотолар'), sh = ss.getSheets()[0];
  sh.getRange(1, 1, 1, 5).setValues([['attemptId', 'at', 'sec', 'kind', 'img']]);
  sh.setFrozenRows(1);
  p.setProperty('PHOTOS', ss.getId());
  return sh;
}
/** Мерзімі өткен фотолар: күніне бір рет, сол күнгі алғашқы сұраныста өшеді */
function purge_() {
  const p = PropertiesService.getScriptProperties(), day = new Date().toISOString().slice(0, 10);
  if (!p.getProperty('PHOTOS') || p.getProperty('PURGED') === day) return;
  try { photos_.remove(k => k.at < Date.now() - Core.PHOTO_DAYS * 864e5); p.setProperty('PURGED', day); } catch (err) { console.warn(err); }
}
const photos_ = {
  keys(sh) { const n = sh.getLastRow(); return n < 2 ? [] : sh.getRange(2, 1, n - 1, 2).getValues().map(r => ({ attemptId: String(r[0]), at: Number(r[1]) })); },
  add(o) { photoSheet_().appendRow([o.attemptId, o.at, o.sec, o.kind, o.img]); },
  count(id) { return this.keys(photoSheet_()).filter(k => k.attemptId === id).length; },
  list(id) {
    const sh = photoSheet_(), out = [];
    this.keys(sh).forEach((k, i) => { if (k.attemptId === id) { const r = sh.getRange(i + 2, 1, 1, 5).getValues()[0]; out.push({ attemptId: k.attemptId, at: k.at, sec: Number(r[2]), kind: String(r[3]), img: String(r[4]) }); } });
    return out;
  },
  remove(pred) {
    const sh = photoSheet_(), hit = this.keys(sh).map(pred);
    if (!hit.some(Boolean)) return;
    sh.insertRowsAfter(sh.getMaxRows(), 1); // Sheets барлық жолды өшіртпейді
    for (let i = hit.length - 1; i >= 0; i--) if (hit[i]) { let n = 1; while (i > 0 && hit[i - 1]) { i--; n++; } sh.deleteRows(i + 2, n); }
  }
};

function db_() {
  const cache = {};
  const cols = t => Object.keys(Core.SCHEMA[t].cols), type = (t, c) => Core.SCHEMA[t].cols[c];
  const enc = (t, o) => cols(t).map(c => {
    const k = type(t, c), v = o[c];
    if (k === 'n') return Number(v) || 0;
    const s = k === 'j' ? JSON.stringify(v === undefined ? null : v) : String(v === undefined || v === null ? '' : v);
    if (s.length > 49000) throw new Error('Мәтін тым ұзын.');
    return /^[=+\-@']/.test(s) ? ZW + s : s;
  });
  const dec = (t, row, i) => {
    const o = { _row: i + 2 };
    cols(t).forEach((c, k) => {
      const v = row[k], ty = type(t, c);
      const s = String(v).replace(/^\u200B/, '');
      o[c] = ty === 'n' ? Number(v) || 0 : ty === 'j' ? (s ? JSON.parse(s) : null) : s;
    });
    return o;
  };
  const write = (t, row, objs) => {
    if (!objs.length) return;
    const sh = sheet_(t), need = row + objs.length - 1, fmt = cols(t).map(c => type(t, c) === 'n' ? '0' : '@');
    if (need > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), need - sh.getMaxRows());
    sh.getRange(row, 1, objs.length, fmt.length).setNumberFormats(objs.map(() => fmt)).setValues(objs.map(o => enc(t, o)));
  };
  const all = t => {
    if (!cache[t]) {
      const sh = sheet_(t), n = sh.getLastRow();
      cache[t] = n < 2 ? [] : sh.getRange(2, 1, n - 1, cols(t).length).getValues().map((r, i) => dec(t, r, i)).filter(o => o[cols(t)[0]]);
    }
    return cache[t];
  };
  return {
    all,
    insert(t, o) { all(t); o._row = sheet_(t).getLastRow() + 1; write(t, o._row, [o]); cache[t].push(o); },
    update(t, o) { write(t, o._row, [o]); },
    replaceWhere(t, pred, add) {
      const old = all(t), rest = old.filter(o => !pred(o));
      if (rest.length === old.length && !add.length) return;
      const next = rest.concat(add), sh = sheet_(t), last = sh.getLastRow();
      write(t, 2, next);
      if (last > next.length + 1) sh.getRange(next.length + 2, 1, last - next.length - 1, cols(t).length).clearContent();
      next.forEach((o, i) => { o._row = i + 2; }); cache[t] = next;
    },
    now: () => Date.now(), uuid: () => Utilities.getUuid(), secret: secret_, teacherCode: teacherCode_, photos: photos_
  };
}
