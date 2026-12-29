// Кіру, тіркелу және рөлге қарай бет таңдау
(function () {
  const { esc, root, busy } = UI;
  let mode = 'login', role = 'student', cat = null; // cat: ашық тесттер, null — жүктелуде, [] — жоқ
  const field = (label, name, attr, hint) => `<label class="field"><span>${label}</span><input name="${name}" required ${attr || ''}>${hint ? `<small>${hint}</small>` : ''}</label>`;

  // Тест пен топты таңдау. Тізім болмаса немесе тест барлық топқа ашық болса, топ қолмен жазылады
  const typed = hint => field('Топ', 'group', 'maxlength="30" autocomplete="off"', hint || 'Мысалы: А-9-26');
  function groups() {
    const box = document.getElementById('grp'); if (!box) return;
    const btn = document.querySelector('#f .btn'); btn.disabled = !cat;
    if (!cat) { box.innerHTML = '<p class="dim" role="status">Тесттер мен топтар жүктелуде…</p>'; return; }
    if (!cat.length) { box.innerHTML = typed(); return; }
    const opts = (list, ask) => (list.length > 1 ? `<option value="">${ask}</option>` : '') + list.map(([v, n]) => `<option value="${esc(v)}">${esc(n)}</option>`).join('');
    box.innerHTML = `<label class="field"><span>Тест</span><select name="testId" required>${opts(cat.map(t => [t.id, t.title]), 'Тестті таңдаңыз')}</select></label><div id="grp2"></div>`;
    const sel = box.querySelector('select'), second = () => {
      const t = cat.find(x => x.id === sel.value);
      document.getElementById('grp2').innerHTML = !t ? '' : t.groups.length ? `<label class="field"><span>Топ</span><select name="group" required>${opts(t.groups.map(g => [g, g]), 'Тобыңызды таңдаңыз')}</select><small>Тобыңыз тізімде жоқ болса, оқытушыға айтыңыз</small></label>` : typed('Бұл тест барлық топқа ашық. Мысалы: А-9-26');
    };
    sel.onchange = second; second();
  }
  async function loadCatalog() {
    cat = null;
    try { cat = (await API.call('catalog')).tests; } catch (e) { console.warn(e); cat = []; }
    groups();
  }

  function auth(msg) {
    Camera.stop();
    const reg = mode === 'register', t = role === 'teacher';
    root().innerHTML = `<div class="auth">
      <section class="hero"><div class="bubbles" aria-hidden="true">${Array.from({ length: 40 }, (_, i) => `<i class="${[2, 5, 11, 12, 19, 20, 26, 33, 35].includes(i) ? 'on' : ''}"></i>`).join('')}</div>
        <h1>Тест платформасы</h1><p>Кез келген құрылғыдан кіріп, тест тапсырыңыз. Нәтиже бірден шығады.</p></section>
      <form class="card" id="f">
        <div class="tabs"><button type="button" data-m="login" class="${reg ? '' : 'on'}">Кіру</button><button type="button" data-m="register" class="${reg ? 'on' : ''}">Тіркелу</button></div>
        ${msg ? `<p class="note">${esc(msg)}</p>` : ''}
        ${reg ? `<div class="seg"><label><input type="radio" name="role" value="student" ${t ? '' : 'checked'}><span>Студент</span></label><label><input type="radio" name="role" value="teacher" ${t ? 'checked' : ''}><span>Оқытушы</span></label></div>
          <div class="two">${field('Тегі', 'surname', 'maxlength="40" autocomplete="family-name"')}${field('Аты', 'name', 'maxlength="40" autocomplete="given-name"')}</div>
          ${t ? field('Шақыру коды', 'code', 'autocomplete="off"', API.demo ? 'Демо режимдегі код: DEMO' : 'Кодты платформа иесінен алыңыз') : '<div id="grp"></div>'}` : ''}
        ${field('Логин', 'login', 'minlength="3" maxlength="30" autocapitalize="none" autocomplete="username"', reg ? 'Кемінде 3 таңба, бос орынсыз' : '')}
        ${field('Құпиясөз', 'pass', `type="password" ${reg ? 'minlength="6"' : ''} autocomplete="${reg ? 'new-password' : 'current-password'}"`, reg ? 'Кемінде 6 таңба' : 'Ұмытсаңыз, оқытушыңыз жаңасын береді')}
        <button class="btn wide">${reg ? 'Тіркелу' : 'Кіру'}</button>
      </form></div>`;
    const f = document.getElementById('f');
    f.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { mode = b.dataset.m; auth(); if (mode === 'register') loadCatalog(); });
    groups();
    f.querySelectorAll('[name=role]').forEach(r => r.onchange = () => { role = r.value; const old = Object.fromEntries(new FormData(f)); auth(); ['surname', 'name', 'login', 'pass'].forEach(k => document.getElementById('f').elements[k].value = old[k] || ''); });
    f.onsubmit = e => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f)), pass = d.pass; delete d.pass;
      busy(f.querySelector('.btn'), async () => { await API.enter(mode, Object.assign(d, { hash: API.hash(d.login, pass) })); mode = 'login'; render(); });
    };
  }
  function render(msg) {
    const s = API.session;
    if (!s) return auth(msg);
    (s.user.role === 'teacher' ? Teacher : Student).open();
  }
  async function password() {
    const r = await UI.dialog(`<h2>Құпиясөзді өзгерту</h2>${field('Қазіргі құпиясөз', 'old', 'type="password" autocomplete="current-password"')}${field('Жаңа құпиясөз', 'neu', 'type="password" minlength="6" autocomplete="new-password"')}`,
      [{ t: 'Болдырмау', v: null, c: 'ghost' }, { t: 'Өзгерту', v: 'ok' }]);
    if (!r) return;
    const l = API.session.user.login;
    busy(null, async () => { API.set(await API.call('changePass', { old: API.hash(l, r.f.old), hash: API.hash(l, r.f.neu) })); UI.toast('Құпиясөз өзгерді.'); });
  }
  // Жоғарғы жолақ: екі рөлге ортақ
  function header(nav) {
    const u = API.session.user;
    return `<header><b class="logo">Тест платформасы</b><nav>${nav || ''}</nav><div class="who"><span>${esc(u.surname)} ${esc(u.name)}${u.group ? ' · ' + esc(u.group) : ''}</span><button class="link" data-h="pass">Құпиясөз</button><button class="link" data-h="out">Шығу</button></div></header>`;
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-h]'); if (!b) return;
    if (b.dataset.h === 'pass') password();
    else Promise.resolve(Teacher.canLeave()).then(ok => { if (ok) { API.set(null); render(); } });
  });
  window.App = { render, header, field };
  document.getElementById('demo').hidden = !API.demo;
  API.load(); render();
})();
