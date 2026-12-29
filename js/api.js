// Серверге сұраныс: Apps Script немесе демо режимде осы браузердің өзі
(function () {
  const URL_ = window.APP_CONFIG.API_URL, KEY = 'tst_session', DB = 'tst_demo_db';
  let shots = []; // демо режимде фотолар бет жабылғанша ғана сақталады
  const photos = { add: o => { shots.push(o); }, count: id => shots.filter(p => p.attemptId === id).length, list: id => shots.filter(p => p.attemptId === id), remove: f => { shots = shots.filter(p => !f(p)); } };
  function demo(d) {
    const T = Object.assign({ users: [], tests: [], questions: [], attempts: [] }, JSON.parse(localStorage.getItem(DB) || '{}'));
    const c = v => JSON.parse(JSON.stringify(v)), put = () => localStorage.setItem(DB, JSON.stringify(T));
    const db = {
      all: t => T[t], insert: (t, o) => { T[t].push(c(o)); put(); },
      update: (t, o) => { const k = t === 'users' ? 'login' : 'id'; T[t][T[t].findIndex(x => x[k] === o[k])] = c(o); put(); },
      replaceWhere: (t, p, add) => { T[t] = T[t].filter(x => !p(x)).concat(c(add)); put(); },
      now: () => Date.now(), uuid: () => crypto.randomUUID(), secret: () => 'demo', teacherCode: () => 'DEMO', photos
    };
    return c(Core.create(db, sha256)(d));
  }
  async function send(d, keepalive) {
    if (!URL_) return demo(d);
    let res;
    try { res = await fetch(URL_, { method: 'POST', body: JSON.stringify(d), keepalive: !!keepalive }); }
    catch (e) { throw Object.assign(new Error('Интернет байланысы жоқ. Қайталап көріңіз.'), { network: true }); }
    let j; try { j = await res.json(); } catch (e) { throw Object.assign(new Error('Сервер жауап бермеді. Қайталап көріңіз.'), { network: true }); }
    if (j.error) throw new Error(j.error);
    return j;
  }
  const API = window.API = {
    demo: !URL_, session: null,
    load() { try { this.session = JSON.parse(localStorage.getItem(KEY)); } catch (e) { } return this.session; },
    set(s) { this.session = s; s ? localStorage.setItem(KEY, JSON.stringify(s)) : localStorage.removeItem(KEY); },
    hash: (login, pass) => sha256('test::' + String(login).trim().toLowerCase() + '::' + pass),
    async call(action, data, keepalive) {
      try { return await send(Object.assign({ action, token: this.session && this.session.token }, data), keepalive); }
      catch (e) { if (/^Сессия аяқталды/.test(e.message) && this.session) { this.set(null); window.App.render(e.message); } throw e; }
    },
    async enter(action, data) { this.set(await send(Object.assign({ action }, data))); }
  };
})();
