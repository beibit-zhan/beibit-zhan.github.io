// Студент: тест тізімі, тест тапсыру, нәтиже
(function () {
  const { esc, root, busy, toast, date } = UI;
  const clock = ms => { const s = Math.ceil(ms / 1000); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  function resultCard(r) {
    return `<article class="card res ${r.passed ? 'ok' : 'no'}"><div class="row"><div><h3>${esc(r.title)}</h3><small>${date(r.finished)}</small></div><strong class="pc">${r.percent}%</strong></div>
      <p><span class="tag ${r.passed ? 'ok' : 'no'}">${r.passed ? 'Өтті' : 'Өтпеді'}</span> ${r.score} / ${r.max} балл${r.reason ? ' · ' + UI.REASON[r.reason] : ''}</p>
      ${r.sections.length > 1 ? `<div class="secs">${r.sections.map(s => { const p = Math.round(s.score / s.max * 100); return `<div><span>${esc(s.name)}</span><b>${p}%</b><i class="bar"><i style="width:${p}%"></i></i></div>`; }).join('')}</div>` : ''}</article>`;
  }
  async function open() {
    UI.loading();
    let h; try { h = await API.call('home'); } catch (e) { if (API.session) { root().innerHTML = `${App.header()}<div class="wrap"><div class="empty"><p>${esc(e.message)}</p><button class="btn" id="again">Қайталау</button></div></div>`; document.getElementById('again').onclick = open; } return; }
    API.session.user = h.user; API.set(API.session);
    root().innerHTML = App.header() + `<div class="wrap">
      <h1>Ашық тесттер</h1>
      ${h.tests.length ? `<div class="grid">${h.tests.map(t => {
        const over = t.attempts && t.used >= t.attempts && !t.active;
        return `<article class="card"><h3>${esc(t.title)}</h3><p>${t.count} сұрақ · ${t.minutes} минут · өту шегі ${t.pass}%${t.camera ? ' · камерамен' : ''}</p>${t.sections.length > 1 ? `<p class="dim">${t.sections.map(esc).join(' · ')}</p>` : ''}
          <p class="dim">${t.attempts ? `Талпыныс: ${t.used} / ${t.attempts}` : 'Талпыныс шектелмеген'}</p>
          <button class="btn" data-t="${t.id}" ${over ? 'disabled' : ''}>${t.active ? 'Жалғастыру' : over ? 'Талпыныс таусылды' : 'Бастау'}</button></article>`; }).join('')}</div>` : '<div class="empty"><p>Тобыңызға ашық тест әзірге жоқ. Оқытушы ашқанда осы жерде шығады.</p></div>'}
      <h2>Нәтижелерім</h2>${h.results.length ? `<div class="grid">${h.results.map(resultCard).join('')}</div>` : '<p class="dim">Әзірге тапсырылған тест жоқ.</p>'}</div>`;
    root().querySelectorAll('[data-t]').forEach(b => b.onclick = () => begin(h.tests.find(t => t.id === b.dataset.t), b));
  }

  async function begin(t, btn) {
    const ok = await UI.dialog(`<h2>${esc(t.title)}</h2><ul class="rules"><li>Уақыт: <b>${t.minutes} минут</b>. Бастаған соң тоқтамайды.</li><li>Тест толық экранда өтеді. Басқа бетке, қосымшаға өтпеңіз, толық экраннан шықпаңыз.</li><li><b>Бірінші рет шықсаңыз</b> — ескерту, <b>екінші рет шықсаңыз</b> — тест аяқталады.</li>${t.camera ? '' : '<li>Камера мен микрофон қолданылмайды.</li>'}</ul>${t.camera ? consent(t) : ''}`,
      [{ t: 'Кейін', v: null, c: 'ghost' }, { t: t.active ? 'Жалғастыру' : 'Бастау', v: 'ok' }]);
    if (!ok) return;
    let cam = false;
    if (t.camera && ok.f.agree) { cam = await setup(t); if (cam === null) return Camera.stop(); }
    const fs = Proctor.enterFullscreen(); // батырма басылған сәтте сұралуы керек
    busy(btn, async () => {
      try {
        const r = await API.call('start', { testId: t.id, cam: cam ? 'on' : '' }); await fs;
        if (r.result) return finished(r.result);
        exam(r.attempt, cam);
      } catch (e) { Camera.stop(); await fs; Proctor.exitFullscreen(); throw e; }
    });
  }

  const consent = t => `<div class="note"><b>Бұл тест камерамен өтеді</b><ul class="rules"><li>Тест кезінде бірнеше шағын фото түсіріледі. Видео мен дыбыс жазылмайды.</li><li>Бетіңіз көрінбесе немесе кадрда екінші адам не телефон болса, белгі қойылады да, фото түсіріледі. Тест тоқтамайды, белгіні оқытушы қарайды.</li><li>Фотоны осы тестті құрған оқытушы мен платформа иесі ғана көреді. Олар 30 күннен кейін өшіріледі.</li></ul>
    <label class="check"><input type="checkbox" name="agree" value="1" ${t.camera === 1 ? 'required' : ''}> <span>Фото түсірілуіне келісемін${t.camera === 2 ? '. Келіспесеңіз, белгілемеңіз: тест камерасыз өтеді, бұл оқытушыға көрінеді' : ''}</span></label></div>`;

  // Камераны тексеру терезесі. true — қосылды, false — камерасыз (рұқсат етілсе), null — бас тартты
  async function setup(t) {
    let on = false, iv;
    const r = await UI.dialog('<h2>Камераны тексеру</h2><div id="cambox" class="cambox"></div><p id="camst" role="status">Камера қосылуда. Браузер сұраса, рұқсат беріңіз.</p><button type="button" class="btn ghost small" id="camre" hidden>Қайталау</button>',
      [{ t: 'Болдырмау', v: null, c: 'ghost' }, { t: 'Бастау', v: 'ok' }], d => {
        const $ = s => d.querySelector(s), go = $('[type=submit]'), say = (m, bad) => { $('#camst').textContent = m; $('#camst').className = bad ? 'bad' : ''; };
        const run = async () => {
          clearInterval(iv); go.disabled = true; $('#camre').hidden = true; say('Камера қосылуда. Браузер сұраса, рұқсат беріңіз.');
          try { const v = await Camera.open(); if (!d.isConnected) return Camera.stop(); $('#cambox').replaceChildren(v); v.play().catch(() => { }); }
          catch (e) { say(e.message + (t.camera === 2 ? ' Камерасыз да бастауға болады, бұл оқытушыға көрінеді.' : ''), true); $('#camre').hidden = false; go.disabled = t.camera !== 2; return; }
          on = true; say('Камера қосылды. Бет тану жүктелуде…');
          const ok = await Camera.model(), from = Date.now();
          if (!d.isConnected) return;
          if (!ok) { say('Камера қосылды. Бет тану бұл құрылғыда істемейді, тек фото түсіріледі.'); go.disabled = false; return; }
          iv = setInterval(() => {
            const n = Camera.faces(); if (n < 0) return;
            if (n === 1) { say('Бәрі дайын. Бетіңіз кадрда көрініп тұр.'); go.disabled = false; }
            else { say(n ? 'Кадрда бірнеше адам бар. Тек өзіңіз отырыңыз.' : 'Бетіңіз көрінбейді. Жарыққа қарап, камераға тура отырыңыз.', true); if (Date.now() - from > 15000) go.disabled = false; } // тану қателессе де, студент қалып қоймауы керек
          }, 500);
        };
        $('#camre').onclick = run; run();
      });
    clearInterval(iv);
    return r ? on : null;
  }

  function exam(a, cam) {
    const KEY = 'tst_att_' + a.id, end = Date.now() + a.left;
    let st; try { st = JSON.parse(localStorage.getItem(KEY)); } catch (e) { }
    const fresh = !st; st = st || { answers: a.answers, exits: 0, away: 0 };
    st.exits = Math.max(st.exits, a.exits); st.away = Math.max(st.away, a.away);
    if (!fresh && st.open && !st.out) st.exits++; // бет тест кезінде жабылған, бірақ саналып үлгермеген
    st.open = false; st.ev = st.ev || (a.cam && a.cam.ev) || [];
    const born = Date.now() - (a.elapsed || 0) * 1000, elapsed = () => Math.round((Date.now() - born) / 1000);
    if (a.cam && a.cam.on && !cam) st.ev.push([elapsed(), 'off']); // камерамен басталып, камерасыз жалғасты
    let cur = 0, timer, proctor, eye = null, sent = false, needFs = false;
    const qs = a.questions, keep = () => localStorage.setItem(KEY, JSON.stringify(st));
    const body = () => ({ attemptId: a.id, answers: st.answers, exits: st.exits, away: st.away, ev: st.ev });
    const halt = () => { proctor && proctor.stop(); eye ? eye.stop() : Camera.stop(); };
    keep();

    async function push(keepalive) {
      if (sent) return;
      try { const r = await API.call('save', body(), keepalive); if (r.result && !sent) { sent = true; halt(); finished(r.result, KEY); } } catch (e) { /* жауаптар браузерде сақтаулы, келесі сақтауда кетеді */ }
    }
    const later = () => { keep(); clearTimeout(timer); timer = setTimeout(push, 4000); };

    async function submit() {
      if (sent) return; sent = true;
      clearTimeout(timer); halt(); st.open = false; keep();
      Proctor.exitFullscreen();
      document.querySelectorAll('dialog').forEach(d => d.remove());
      for (; ;) {
        root().innerHTML = '<div class="loading" role="status">Жауаптар жіберілуде… Бетті жаппаңыз.</div>';
        try { const r = await API.call('submit', body()); return finished(r.result, KEY); }
        catch (e) {
          if (!API.session) return;
          root().innerHTML = `<div class="wrap"><div class="empty"><h2>Жауаптар жіберілмеді</h2><p>${esc(e.message)} Жауаптарыңыз осы құрылғыда сақтаулы.</p><button class="btn" id="re">Қайта жіберу</button></div></div>`;
          await new Promise(r => document.getElementById('re').onclick = r);
        }
      }
    }

    function draw() {
      const q = qs[cur], ans = st.answers[cur] || [];
      document.getElementById('q').innerHTML = `<p class="dim">${esc(q.section)}${q.section ? ' · ' : ''}${cur + 1} / ${qs.length}</p><fieldset><legend>${esc(q.text)}</legend>${q.multi ? '<p class="dim">Бірнеше дұрыс жауап бар</p>' : ''}
        ${q.options.map((o, i) => `<label class="opt"><input type="${q.multi ? 'checkbox' : 'radio'}" name="o" value="${i}" ${ans.includes(i) ? 'checked' : ''}><i>${String.fromCharCode(65 + i)}</i><span>${esc(o)}</span></label>`).join('')}</fieldset>
        <div class="row"><button class="btn ghost" id="prev" ${cur ? '' : 'disabled'}>Алдыңғы</button>${cur < qs.length - 1 ? '<button class="btn" id="next">Келесі</button>' : '<button class="btn" id="fin2">Аяқтау</button>'}</div>`;
      document.querySelectorAll('#q input').forEach(x => x.onchange = () => { st.answers[cur] = [...document.querySelectorAll('#q input:checked')].map(y => +y.value); later(); nav(); });
      document.getElementById('prev').onclick = () => { cur--; draw(); };
      const n = document.getElementById('next'); if (n) n.onclick = () => { cur++; draw(); };
      const f = document.getElementById('fin2'); if (f) f.onclick = ask;
      nav();
    }
    function nav() {
      document.getElementById('nav').innerHTML = qs.map((q, i) => `${i === 0 || q.section !== qs[i - 1].section ? `<small>${esc(q.section)}</small>` : ''}<button class="${(st.answers[i] || []).length ? 'on' : ''} ${i === cur ? 'cur' : ''}" data-i="${i}" aria-label="${i + 1}-сұрақ${(st.answers[i] || []).length ? ', жауап берілген' : ''}">${i + 1}</button>`).join('');
      document.querySelectorAll('#nav button').forEach(b => b.onclick = () => { cur = +b.dataset.i; draw(); });
    }
    async function ask() {
      const left = qs.filter((_, i) => !(st.answers[i] || []).length).length;
      if (await UI.confirm('Тестті аяқтайсыз ба?', left ? `Жауап берілмеген сұрақ: ${left}. Аяқтаған соң өзгерте алмайсыз.` : 'Барлық сұраққа жауап берілді. Аяқтаған соң өзгерте алмайсыз.', 'Аяқтау')) submit();
    }
    function warn(first) {
      let w = document.getElementById('warn'); if (w) return;
      w = document.createElement('div'); w.id = 'warn'; w.setAttribute('role', 'alertdialog');
      w.innerHTML = first ? `<div class="card"><h2>Тест дайын</h2><p>Толық экранға өтсеңіз, сұрақтар ашылады. Уақыт жүріп жатыр.</p><button class="btn">Толық экранға өту</button></div>`
        : `<div class="card"><h2>Сіз тест бетінен шықтыңыз</h2><p>Бұл жазылды: ${st.exits} рет. Тағы бір рет шықсаңыз, тест бірден аяқталады.</p><button class="btn">Тестке қайту</button></div>`;
      document.body.appendChild(w); const b = w.querySelector('button'); b.focus();
      b.onclick = async () => { const ok = await Proctor.enterFullscreen(); if (!first && needFs && !ok) { toast('Толық экран қосылмады. Батырманы қайта басыңыз.', true); return; } w.remove(); if (first) watch(ok); };
    }
    function watch(fullscreen) {
      if (cam) {
        const show = v => { const b = document.getElementById('cam'); if (b) { b.replaceChildren(v); v.play().catch(() => { }); } };
        Camera.open().then(show).catch(() => { });
        eye = Camera.watch({ attemptId: a.id, st, elapsed, left: Math.max(0, end - Date.now()), onVideo: show, onFlag: k => { later(); if (k !== 'nomodel') toast({ noface: 'Бетіңіз камерада көрінбейді. Бұл белгіленді.', many: 'Кадрда бірнеше адам бар. Бұл белгіленді.', phone: 'Камерада телефон көрінді. Бұл белгіленді.', off: 'Камера өшіп қалды. Бұл белгіленді.' }[k], true); } });
      }
      needFs = fullscreen; st.open = true; st.out = false; keep(); draw();
      proctor = Proctor.start({
        strict: true, fullscreen, max: a.maxExits, n: st.exits, sec: st.away, end,
        onTick: (r, left) => { const c = document.getElementById('clock'); if (c) { c.textContent = clock(left); c.classList.toggle('low', left < 60000); } },
        onLeave: r => { if (eye) eye.shoot('exit'); st.exits = r.n; st.away = r.sec; st.out = true; keep(); document.getElementById('exits').textContent = `Шығу: ${r.n} / ${a.maxExits}`; if (r.n < a.maxExits) { warn(); push(true); } },
        onReturn: r => { st.away = r.sec; st.out = false; later(); },
        onEnd: (reason, r) => { st.exits = r.n; st.away = r.sec; submit(); }
      });
    }

    if (st.exits >= a.maxExits || a.left <= 0) return submit();
    root().innerHTML = `<div class="exam"><div class="top"><b>${esc(a.title)}</b>${cam ? '<span id="cam" class="camview"></span>' : ''}<span id="exits">Шығу: ${st.exits} / ${a.maxExits}</span><span id="clock" role="timer">${clock(a.left)}</span><button class="btn small" id="fin">Аяқтау</button></div>
      <div class="cols"><section class="card" id="q"></section><aside id="nav" aria-label="Сұрақтар"></aside></div></div>`;
    document.getElementById('fin').onclick = ask;
    if (Proctor.canFullscreen && !Proctor.isFullscreen()) warn(true); else watch(Proctor.isFullscreen());
  }

  function finished(r, key) {
    Camera.stop();
    if (key) localStorage.removeItem(key);
    const w = document.getElementById('warn'); if (w) w.remove();
    document.querySelectorAll('dialog').forEach(d => d.remove());
    Proctor.exitFullscreen();
    root().innerHTML = `${App.header()}<div class="wrap narrow"><h1>Тест аяқталды</h1>${resultCard(r)}<button class="btn" id="home">Басты бетке</button></div>`;
    document.getElementById('home').onclick = open;
  }
  window.Student = { open };
})();
