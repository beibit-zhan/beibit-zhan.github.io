// Оқытушы кабинеті: тесттер, редактор, статистика, студенттер
(function () {
  const { esc, root, busy, toast, date } = UI;
  const STATUS = { draft: 'Жоба', open: 'Ашық', closed: 'Жабық' };
  let tab = 'tests', dirty = false, stats = null, f = { test: '', sec: '', group: '' };
  let camOk = false, phoneOk = false; // сервер камераны қолдай ма
  const view = () => document.getElementById('view');
  const canLeave = () => !dirty || UI.confirm('Өзгерістер сақталмаған', 'Шықсаңыз, енгізген өзгерістеріңіз жоғалады.', 'Сақтамай шығу', true).then(ok => { if (ok) dirty = false; return ok; });
  window.addEventListener('beforeunload', e => { if (dirty) { e.preventDefault(); e.returnValue = ''; } });

  function open() {
    dirty = false;
    root().innerHTML = App.header([['tests', 'Тесттер'], ['stats', 'Статистика'], ['students', 'Студенттер']].map(([k, n]) => `<button data-tab="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('')) + '<div class="wrap" id="view"></div>';
    root().querySelectorAll('[data-tab]').forEach(b => b.onclick = async () => { if (await canLeave()) { tab = b.dataset.tab; open(); } });
    ({ tests: list, stats: statPage, students })[tab]();
  }
  // Деректі алып, бетті салады; қате болса, қайталау батырмасы
  async function load(action, data, draw) {
    const v = view(); v.innerHTML = '<div class="loading" role="status">Жүктелуде…</div>';
    try { const r = await API.call(action, data); if (v.isConnected) draw(r); }
    catch (e) { console.warn(e); if (!v.isConnected) return; v.innerHTML = `<div class="empty"><p>${esc(e.message)}</p><button class="btn">Қайталау</button></div>`; v.querySelector('button').onclick = () => load(action, data, draw); }
  }

  // ---------- тесттер ----------
  function list() {
    load('tTests', {}, r => {
      view().innerHTML = `<div class="row"><h1>Тесттер</h1><button class="btn" id="new">Жаңа тест</button></div>
        ${r.tests.length ? `<div class="scroll"><table><thead><tr><th>Атауы</th><th>Күйі</th><th>Топтар</th><th class="num">Бөлім</th><th class="num">Сұрақ</th><th class="num">Минут</th><th class="num">Тапсырған</th><th></th></tr></thead><tbody>${r.tests.map(t => `<tr><td><button class="link strong" data-a="edit" data-id="${t.id}">${esc(t.title)}</button></td><td><span class="tag ${t.status}">${STATUS[t.status]}</span></td><td>${t.groups.length ? t.groups.map(esc).join(', ') : 'Барлығы'}</td><td class="num">${t.sections}</td><td class="num">${t.pick && t.pick < t.count ? `${t.pick} / ${t.count}` : t.count}</td><td class="num">${t.minutes}</td><td class="num">${t.attempts}</td>
          <td class="acts"><button class="btn small ghost" data-a="${t.status === 'open' ? 'close' : 'open'}" data-id="${t.id}">${t.status === 'open' ? 'Жабу' : 'Ашу'}</button><button class="btn small ghost" data-a="stat" data-id="${t.id}">Статистика</button><button class="btn small ghost bad" data-a="del" data-id="${t.id}">Жою</button></td></tr>`).join('')}</tbody></table></div>`
          : '<div class="empty"><p>Әзірге тест жоқ. «Жаңа тест» батырмасын басып, сұрақтарды бір-бірлеп немесе мәтіннен қосыңыз.</p></div>'}`;
      camOk = !!r.photos; phoneOk = !!r.phone;
      document.getElementById('new').onclick = () => editor({ title: '', status: 'draft', minutes: 20, pass: 50, attempts: 1, pick: 0, camera: 0, shuffle: true, groups: [], sections: [{ id: crypto.randomUUID(), name: '1-бөлім' }], questions: [] }, r.groups);
      view().querySelectorAll('[data-a]').forEach(b => b.onclick = () => {
        const t = r.tests.find(x => x.id === b.dataset.id), a = b.dataset.a;
        if (a === 'edit') load('tTest', { id: t.id }, x => editor(x.test, x.groups));
        else if (a === 'stat') { tab = 'stats'; f = { test: t.id, sec: '', group: '' }; open(); }
        else if (a === 'del') UI.confirm('Тестті жоясыз ба?', `«${t.title}» тесті, оның сұрақтары мен ${t.attempts} нәтижесі біржола жойылады.`, 'Жою', true).then(ok => ok && busy(b, async () => { await API.call('tDeleteTest', { id: t.id }); toast('Тест жойылды.'); list(); }));
        else busy(b, async () => { await API.call('tSetStatus', { id: t.id, status: a === 'open' ? 'open' : 'closed' }); toast(a === 'open' ? 'Тест ашылды.' : 'Тест жабылды.'); list(); });
      });
    });
  }

  // ---------- редактор ----------
  function editor(t, groups) {
    const blank = sec => ({ sec, text: '', options: ['', '', '', '', ''], correct: [], points: 1 });
    const touch = () => { dirty = true; };
    const all = Array.from(new Set(groups.concat(t.groups))).sort();
    function draw(focus) {
      let n = 0;
      view().innerHTML = `<div class="row"><button class="link" id="back">← Тесттер</button></div>
        <section class="card"><label class="field"><span>Тест атауы</span><input id="title" maxlength="150" value="${esc(t.title)}"></label>
          <div class="four"><label class="field"><span>Уақыты, минут</span><input type="number" min="1" max="300" data-s="minutes" value="${t.minutes}"></label><label class="field"><span>Өту шегі, %</span><input type="number" min="0" max="100" data-s="pass" value="${t.pass}"></label><label class="field"><span>Талпыныс саны</span><input type="number" min="0" max="50" data-s="attempts" value="${t.attempts}"><small>0 — шектеусіз</small></label><label class="field"><span>Берілетін сұрақ саны</span><input type="number" min="0" max="1000" data-s="pick" value="${t.pick || 0}"><small id="pickinfo"></small></label>
          <label class="field"><span>Күйі</span><select id="status">${Object.keys(STATUS).map(k => `<option value="${k}" ${k === t.status ? 'selected' : ''}>${STATUS[k]}</option>`).join('')}</select><small>Студент тек ашық тестті көреді</small></label></div>
          <label class="field camsel"><span>Камера</span><select id="camera" ${camOk ? '' : 'disabled'}>${['Қолданылмайды', 'Міндетті: камерасыз бастауға болмайды', 'Болса қосылады: камерасыз бастағаны белгіленеді'].map((n, i) => `<option value="${i}" ${i === (Number(t.camera) || 0) ? 'selected' : ''}>${n}</option>`).join('')}</select><small>${camOk ? 'Тест кезінде бірнеше фото түсіріледі, бет жоғалса, екі адам не телефон көрінсе, белгі қойылады. Студенттерден алдын ала жазбаша келісім алыңыз, 18-ге толмағандарға ата-анасынан.' + (phoneOk ? '' : ' <b>Телефон белгісі әзірге сақталмайды: Apps Script-ке жаңа Code.gs қойып, қайта жариялаңыз.</b>') : 'Камераны қосу үшін Apps Script-ке жаңа Code.gs қойып, қайта жариялаңыз.'}</small></label>
          <label class="check"><input type="checkbox" id="shuffle" ${t.shuffle ? 'checked' : ''}> Сұрақтар мен жауаптарды араластыру</label>
          <div class="field"><span>Қай топтарға ашық</span><div class="chips">${all.map(g => `<label><input type="checkbox" data-g="${esc(g)}" ${t.groups.includes(g) ? 'checked' : ''}><span>${esc(g)}</span></label>`).join('')}<input id="addg" placeholder="Топ қосу, мысалы А-9-26" maxlength="30" aria-label="Топ қосу"><button class="btn small ghost" id="addgb">Қосу</button></div><small>Тест ашық болса, осы топтар студентке тіркелу бетінде тізім болып шығады. Ешқайсысы белгіленбесе, тест барлық топқа ашық, студент тобын өзі жазады.</small></div></section>
        ${t.sections.map((s, si) => `<section class="sec"><div class="row"><input class="secname" data-sn="${si}" value="${esc(s.name)}" maxlength="100" aria-label="Бөлім атауы"><button class="btn small ghost bad" data-sd="${si}" ${t.sections.length < 2 ? 'hidden' : ''}>Бөлімді жою</button></div>
          ${t.questions.map((q, i) => q.sec !== s.id ? '' : `<div class="card q" data-q="${i}"><div class="row"><b>${++n}-сұрақ</b><span class="row"><label class="pts">Балл <input type="number" min="1" max="100" data-p value="${q.points}"></label><button class="btn small ghost bad" data-qd>Жою</button></span></div>
            <textarea data-t rows="2" maxlength="3000" placeholder="Сұрақ мәтіні" aria-label="Сұрақ мәтіні">${esc(q.text)}</textarea>
            ${q.options.map((o, k) => `<div class="optrow"><input type="checkbox" data-c="${k}" ${q.correct.includes(k) ? 'checked' : ''} title="Дұрыс жауап" aria-label="${k + 1}-жауап дұрыс"><input data-o="${k}" value="${esc(o)}" maxlength="1000" placeholder="${k + 1}-жауап"><button class="x" data-od="${k}" aria-label="Жауапты жою">×</button></div>`).join('')}
            <button class="link" data-oa>+ Жауап қосу</button></div>`).join('')}
          <button class="btn ghost" data-qa="${s.id}">+ Сұрақ қосу</button></section>`).join('')}
        <div class="row start"><button class="btn ghost" id="addsec">+ Бөлім қосу</button><button class="btn ghost" id="import">Мәтіннен қосу</button></div>
        <section class="card xl"><div><h3>Сұрақтарды Excel арқылы қосу</h3><p class="dim">Үлгіні жүктеп алыңыз, толтырып сақтаңыз, содан кейін осы жерге қайта жүктеңіз.</p></div><div class="row start"><button class="btn ghost" id="xltpl">1. Үлгіні жүктеп алу</button><button class="btn ghost" id="xlin">2. Толтырылған файлды қосу</button><input type="file" id="xlfile" accept=".xlsx" hidden></div></section>
        <div class="savebar"><span>${t.sections.length} бөлім, <span id="bank"></span>. Дұрыс жауаптың жанына белгі қойыңыз.</span><button class="btn" id="save">Сақтау</button></div>`;
      const $ = id => document.getElementById(id), re = foc => { touch(); draw(foc); };
      $('back').onclick = async () => { if (await canLeave()) list(); };
      $('title').oninput = e => { t.title = e.target.value; touch(); };
      const info = () => {
        const all = t.questions.length, p = Math.round(Number(t.pick)) || 0;
        $('pickinfo').textContent = p <= 0 ? `0 — барлығы (${all})` : p >= all ? `Барлығы ${all} сұрақ бар, бәрі беріледі` : `${all} сұрақтың ішінен кездейсоқ ${p} сұрақ беріледі`;
        $('bank').textContent = `${all} сұрақ` + (p > 0 && p < all ? `, студентке ${p} сұрақ беріледі` : '');
      };
      info();
      view().querySelectorAll('[data-s]').forEach(x => x.oninput = () => { t[x.dataset.s] = x.value; touch(); if (x.dataset.s === 'pick') info(); });
      $('status').onchange = e => { t.status = e.target.value; touch(); };
      $('camera').onchange = e => { t.camera = Number(e.target.value); touch(); };
      $('shuffle').onchange = e => { t.shuffle = e.target.checked; touch(); };
      view().querySelectorAll('[data-g]').forEach(x => x.onchange = () => { t.groups = t.groups.filter(g => g !== x.dataset.g); if (x.checked) t.groups.push(x.dataset.g); touch(); });
      const addG = () => { const g = $('addg').value.trim().toUpperCase().replace(/\s+/g, ''); if (!g) return; const e = all.find(x => Core.groupKey(x) === Core.groupKey(g)) || g; if (!all.includes(e)) all.push(e); if (!t.groups.includes(e)) t.groups.push(e); re('#addg'); };
      $('addgb').onclick = addG; $('addg').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); addG(); } };
      view().querySelectorAll('[data-sn]').forEach(x => x.oninput = () => { t.sections[x.dataset.sn].name = x.value; touch(); });
      view().querySelectorAll('[data-sd]').forEach(x => x.onclick = async () => {
        const s = t.sections[x.dataset.sd], c = t.questions.filter(q => q.sec === s.id).length;
        if (c && !await UI.confirm('Бөлімді жоясыз ба?', `«${s.name}» бөлімі ${c} сұрағымен бірге алынады.`, 'Жою', true)) return;
        t.sections = t.sections.filter(y => y !== s); t.questions = t.questions.filter(q => q.sec !== s.id); re();
      });
      view().querySelectorAll('[data-q]').forEach(el => {
        const i = +el.dataset.q, q = t.questions[i], me = `[data-q="${i}"] `;
        el.querySelector('[data-t]').oninput = e => { q.text = e.target.value; touch(); };
        el.querySelector('[data-p]').oninput = e => { q.points = e.target.value; touch(); };
        el.querySelector('[data-qd]').onclick = () => { t.questions.splice(i, 1); re(); };
        el.querySelector('[data-oa]').onclick = () => { q.options.push(''); re(me + `[data-o="${q.options.length - 1}"]`); };
        el.querySelectorAll('[data-o]').forEach(x => x.oninput = () => { q.options[x.dataset.o] = x.value; touch(); });
        el.querySelectorAll('[data-c]').forEach(x => x.onchange = () => { const k = +x.dataset.c; q.correct = q.correct.filter(y => y !== k); if (x.checked) q.correct.push(k); touch(); });
        el.querySelectorAll('[data-od]').forEach(x => x.onclick = () => { const k = +x.dataset.od; q.options.splice(k, 1); q.correct = q.correct.filter(y => y !== k).map(y => y > k ? y - 1 : y); re(me + '[data-oa]'); });
      });
      view().querySelectorAll('[data-qa]').forEach(b => b.onclick = () => { t.questions.push(blank(b.dataset.qa)); re(`[data-q="${t.questions.length - 1}"] [data-t]`); });
      $('addsec').onclick = () => { t.sections.push({ id: crypto.randomUUID(), name: (t.sections.length + 1) + '-бөлім' }); re(`[data-sn="${t.sections.length - 1}"]`); };
      $('import').onclick = importText;
      $('xltpl').onclick = () => UI.download(Xlsx.template(), 'test-suraqtary-ulgi.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
      $('xlin').onclick = () => $('xlfile').click();
      $('xlfile').onchange = e => { const file = e.target.files[0]; e.target.value = ''; if (file) busy($('xlin'), () => importExcel(file)); };
      $('save').onclick = e => busy(e.currentTarget, async () => {
        if ($('addg').value.trim()) addG(); // «Қосу» басылмай қалған топ жоғалмасын
        // Сұрақтар бөлім ретімен сақталады, сонда қате нөмірі беттегі нөмірмен сәйкес
        t.questions = t.sections.flatMap(s => t.questions.filter(q => q.sec === s.id));
        const r = await API.call('tSaveTest', { test: t }); dirty = false; toast('Тест сақталды.');
        await load('tTest', { id: r.id }, x => { editor(x.test, x.groups); if (Number(t.pick) > 0 && x.test.pick === undefined) toast('Берілетін сұрақ саны сақталмады: серверде ескі код тұр. Apps Script-ті жаңартыңыз.', true); });
      });
      if (focus) { const x = view().querySelector(focus); if (x) x.focus(); }
    }
    async function importText() {
      const r = await UI.dialog(`<h2>Сұрақтарды мәтіннен қосу</h2><p># — бөлім, + — дұрыс жауап, - — бұрыс жауап. «A) … B) … Жауабы: B» түрі де оқылады.</p><textarea name="src" rows="14" placeholder="# Бірінші бөлім&#10;1. Қазақстанның астанасы қай қала?&#10;+ Астана&#10;- Алматы&#10;- Шымкент&#10;- Ақтау&#10;- Атырау" aria-label="Сұрақтар мәтіні"></textarea><p class="dim" id="pv">Мәтінді қойыңыз.</p>`,
        [{ t: 'Болдырмау', v: null, c: 'ghost' }, { t: 'Қосу', v: 'ok' }], d => {
          const ta = d.querySelector('textarea'), pv = d.querySelector('#pv'), ok = d.querySelector('[type=submit]'); ok.disabled = true;
          ta.oninput = () => { const p = parseQuestions(ta.value), n = p.sections.reduce((s, x) => s + x.questions.length, 0); ok.disabled = !n || p.errors.length > 0; pv.innerHTML = `Оқылған сұрақ: ${n}${p.errors.length ? '<br>' + p.errors.slice(0, 5).map(esc).join('<br>') : ''}`; };
        });
      if (!r) return;
      add(parseQuestions(r.f.src).sections);
    }
    async function importExcel(file) {
      const r = await Xlsx.read(await file.arrayBuffer());
      if (!r.count) return toast('Файлда сұрақ жоқ. «Сұрақтар» парағын толтырып, сақтап, қайта жүктеңіз.', true);
      if (r.errors.length) return void await UI.dialog(`<h2>Файлда қате бар</h2><p>Ешбір сұрақ қосылған жоқ. Мына жолдарды түзетіп, файлды сақтап, қайта жүктеңіз:</p><ul class="errs">${r.errors.slice(0, 50).map(x => `<li>${esc(x)}</li>`).join('')}</ul>${r.errors.length > 50 ? `<p>Тағы ${r.errors.length - 50} қате бар.</p>` : ''}`, [{ t: 'Түсінікті', v: 'ok' }]);
      add(r.sections);
    }
    // Оқылған сұрақтарды тестке қосады: аты бірдей бөлім болса, соған
    function add(list) {
      let n = 0;
      list.forEach(s => {
        let sec = s.name ? t.sections.find(x => x.name.trim().toLowerCase() === s.name.toLowerCase()) : t.sections[t.sections.length - 1];
        if (!sec) { const one = t.sections[0]; if (t.sections.length === 1 && !t.questions.length) { one.name = s.name; sec = one; } else t.sections.push(sec = { id: crypto.randomUUID(), name: s.name }); }
        s.questions.forEach(q => { n++; t.questions.push(Object.assign({ sec: sec.id, points: 1 }, q)); });
      });
      dirty = true; draw(); toast(`${n} сұрақ қосылды. Тексеріп, «Сақтау» батырмасын басыңыз.`);
    }
    draw();
  }

  // Қайта тапсыру: рұқсат беру батырмасы немесе қазіргі күйі
  function retake(a) {
    const t = stats.tests.find(x => x.id === a.testId), mine = stats.attempts.filter(x => x.testId === a.testId && x.login === a.login);
    if (t.attempts === undefined) return ''; // серверде ескі код
    if (a.extra) return mine.some(x => x.started > a.started) ? '<small>Қайта тапсырды</small>' : `<span class="tag ok">Рұқсат берілді</span> <button class="link" data-re="${a.id}" data-off>Қайтару</button>`;
    if (!t.attempts || mine.filter(x => !x.extra).length < t.attempts) return '<small>Талпынысы бар</small>';
    return `<button class="btn small ghost" data-re="${a.id}">Қайта рұқсат</button>`;
  }

  // ---------- камера: белгілер мен фотолар ----------
  const mmss = s => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
  function camCell(a) {
    if (!a.cam) return '—';
    if (!a.cam.on) return '<span class="tag no">Камерасыз</span>';
    const n = Stats.flags(a);
    return `<button class="btn small ghost${n ? ' bad' : ''}" data-cam="${a.id}">${n ? `${n} белгі` : 'Белгі жоқ'}</button>`;
  }
  async function photos(a) {
    const { photos: p } = await API.call('tPhotos', { attemptId: a.id }), ev = a.cam.ev;
    await UI.dialog(`<h2>${esc(a.fullname)}</h2><p class="dim">${esc(a.title)} · ${date(a.finished)}</p>
      ${ev.length ? `<ul class="rules">${ev.map(x => `<li><b>${mmss(x[0])}</b> ${esc(Camera.LABEL[x[1]] || x[1])}</li>`).join('')}</ul>` : '<p>Күдікті сәт байқалмады.</p>'}
      ${p.length ? `<div class="shots">${p.sort((x, y) => x.sec - y.sec).map(x => `<figure class="${['start', 'random'].includes(x.kind) ? '' : 'hit'}"><img src="${esc(x.img)}" alt="${esc(Camera.LABEL[x.kind] || '')}, ${mmss(x.sec)}"><figcaption>${mmss(x.sec)} · ${esc(Camera.LABEL[x.kind] || '')}</figcaption></figure>`).join('')}</div>` : '<p class="dim">Фото жоқ: түсірілмеген немесе 30 күннен кейін өшірілген.</p>'}
      <p class="dim">Белгі бұзушылықтың дәлелі емес: жарық нашар болса, бет те, телефон да қате танылуы мүмкін. Фотоны қарап, өзіңіз шешіңіз.</p>`, [{ t: 'Жабу', v: 'ok' }], d => { d.className = 'wide'; });
  }

  // ---------- статистика ----------
  function statPage() { load('tStats', {}, r => { stats = r; if (!r.tests.some(t => t.id === f.test)) f.test = ''; drawStats(); }); }
  const bars = (rows, name) => rows.length ? `<div class="bars">${rows.map(r => `<div><span>${esc(r.name)}${r.test && !f.test ? ` <small>${esc(r.test)}</small>` : ''}${r.n ? ` <small>${r.n} нәтиже</small>` : ''}</span><b>${r.avg}%</b><i class="bar" role="img" aria-label="${esc(r.name)}: ${r.avg}%"><i style="width:${r.avg}%"></i></i></div>`).join('')}</div>` : `<p class="dim">${name}</p>`;
  function drawStats() {
    const s = stats, shown = s.tests.filter(t => !f.test || t.id === f.test);
    if (!shown.some(t => t.sections.some(x => x.id === f.sec))) f.sec = '';
    const groups = new Map(); s.attempts.forEach(a => { const k = Core.groupKey(a.group); if (!groups.has(k)) groups.set(k, a.group); });
    if (f.group && !groups.has(Core.groupKey(f.group))) f.group = '';
    const r = Stats.compute(s, f), live = s.attempts.filter(a => a.status === 'active' && (!f.test || a.testId === f.test) && (!f.group || Core.groupKey(a.group) === Core.groupKey(f.group))).length;
    const cams = r.rows.some(a => a.cam);
    const opt = (v, n, c) => `<option value="${esc(v)}" ${v === c ? 'selected' : ''}>${esc(n)}</option>`;
    view().innerHTML = `<div class="row"><h1>Статистика</h1><span class="row"><button class="btn small ghost" id="ref">Жаңарту</button><button class="btn small" id="csv" ${r.rows.length ? '' : 'disabled'}>Excel-ге жүктеу</button></span></div>
      <div class="filters"><label class="field"><span>Тест</span><select data-f="test">${opt('', 'Барлық тест', f.test)}${s.tests.map(t => opt(t.id, t.title, f.test)).join('')}</select></label>
        <label class="field"><span>Бөлім</span><select data-f="sec">${opt('', 'Барлық бөлім', f.sec)}${shown.map(t => { const o = t.sections.map(x => opt(x.id, x.name, f.sec)).join(''); return f.test ? o : `<optgroup label="${esc(t.title)}">${o}</optgroup>`; }).join('')}</select></label>
        <label class="field"><span>Топ</span><select data-f="group">${opt('', 'Барлық топ', f.group)}${[...groups.values()].sort().map(g => opt(g, g, f.group)).join('')}</select></label></div>
      <div class="kpi"><div><b>${r.rows.length}</b>нәтиже</div><div><b>${r.students}</b>студент</div><div><b>${r.avg}%</b>орташа</div><div><b>${r.pass}%</b>өткендер</div><div><b>${r.stopped}</b>беттен шығып тоқтаған</div>${cams ? `<div><b>${r.rows.filter(Stats.flags).length}</b>камера белгісі бар</div>` : ''}${live ? `<div><b>${live}</b>қазір тапсыруда</div>` : ''}</div>
      ${r.rows.length ? `<div class="two"><section class="card"><h2>Топтар</h2>${bars(r.groups, '')}</section><section class="card"><h2>Бөлімдер</h2>${bars(r.sections, 'Дерек жоқ.')}</section></div>
      ${r.hard.length ? `<section class="card"><h2>Ең қиын сұрақтар</h2><ol class="hard">${r.hard.map(q => `<li><span>${esc(q.text)}</span><b>${q.ok}%</b></li>`).join('')}</ol><small class="dim">Пайыз — дұрыс жауап бергендер үлесі.</small></section>` : ''}
      <h2>Нәтижелер</h2><div class="scroll${cams ? ' tight' : ''}"><table><thead><tr><th>Студент</th><th>Топ</th><th>Тест</th><th class="num">Балл</th><th class="num">%</th><th>Нәтиже</th><th>Беттен шығу</th>${cams ? '<th>Камера</th>' : ''}<th>Аяқтаған уақыты</th><th></th></tr></thead><tbody>${r.rows.map(a => `<tr><td>${esc(a.fullname)}</td><td class="nw">${esc(a.group)}</td><td>${esc(a.title)}</td><td class="num">${a.score}/${a.max}</td><td class="num"><b>${a.percent}</b></td><td><span class="tag ${a.passed ? 'ok' : 'no'}">${a.passed ? 'Өтті' : 'Өтпеді'}</span></td><td>${a.exits ? `${a.exits} рет, ${a.away} с` : '—'}${a.reason ? `<br><small>${UI.REASON[a.reason]}</small>` : ''}</td>${cams ? `<td class="nw">${camCell(a)}</td>` : ''}<td>${date(a.finished)}</td><td class="acts re">${retake(a)} <button class="btn small ghost bad" data-del="${a.id}">Жою</button></td></tr>`).join('')}</tbody></table></div>`
        : `<div class="empty"><p>${s.attempts.length ? 'Бұл сүзгі бойынша нәтиже жоқ. Басқа тест, бөлім немесе топ таңдаңыз.' : 'Әзірге ешкім тест тапсырған жоқ.'}</p></div>`}`;
    view().querySelectorAll('[data-f]').forEach(x => x.onchange = () => { f[x.dataset.f] = x.value; if (x.dataset.f === 'test') f.sec = ''; drawStats(); const y = view().querySelector(`[data-f="${x.dataset.f}"]`); y && y.focus(); });
    document.getElementById('ref').onclick = statPage;
    document.getElementById('csv').onclick = () => UI.download(Stats.csv(r.rows, UI.REASON), 'test-natijeleri.csv', 'text/csv;charset=utf-8');
    view().querySelectorAll('[data-re]').forEach(b => b.onclick = async () => {
      const a = s.attempts.find(x => x.id === b.dataset.re), t = s.tests.find(x => x.id === a.testId), allow = !('off' in b.dataset);
      if (allow && !await UI.confirm('Қайта тапсыруға рұқсат бересіз бе?', `${a.fullname} «${t.title}» тестін тағы бір рет тапсыра алады. Қазіргі нәтижесі сақталады.`, 'Рұқсат беру')) return;
      busy(b, async () => {
        await API.call('tAllowRetake', { attemptId: a.id, allow }); a.extra = allow;
        toast(!allow ? 'Рұқсат қайтарылды.' : t.status === 'open' ? 'Рұқсат берілді. Студент бетін жаңартса, «Бастау» батырмасы шығады.' : 'Рұқсат берілді. Тест қазір жабық: студент кіруі үшін оны «Тесттер» бетінде ашыңыз.');
        drawStats();
      });
    });
    view().querySelectorAll('[data-cam]').forEach(b => b.onclick = () => busy(b, () => photos(r.rows.find(x => x.id === b.dataset.cam))));
    view().querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      const a = r.rows.find(x => x.id === b.dataset.del);
      if (await UI.confirm('Нәтижені жоясыз ба?', `${a.fullname}, «${a.title}»: ${a.percent}%. Жойылған соң студентке бір талпыныс қайтарылады.`, 'Жою', true)) busy(b, async () => { await API.call('tDeleteAttempt', { attemptId: a.id }); s.attempts = s.attempts.filter(x => x.id !== a.id); toast('Нәтиже жойылды.'); drawStats(); });
    });
  }

  // ---------- студенттер ----------
  function students() {
    load('tStudents', {}, r => {
      let g = '';
      const groups = Array.from(new Set(r.students.map(s => s.group))).sort();
      const draw = () => {
        const rows = r.students.filter(s => !g || s.group === g).sort((a, b) => (a.group + a.surname).localeCompare(b.group + b.surname, 'kk'));
        view().innerHTML = `<div class="row"><h1>Студенттер</h1><label class="field inline"><span>Топ</span><select id="g"><option value="">Барлық топ</option>${groups.map(x => `<option ${x === g ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select></label></div><p class="dim">${r.mine ? 'Тек сіздің тесттеріңізге қатысты топтардың студенттері.' : 'Сервер коды ескі: әзірге барлық студент көрініп тұр. Apps Script-ке жаңа Code.gs қойып, қайта жариялаңыз.'}</p>
          ${rows.length ? `<div class="scroll"><table><thead><tr><th>Аты-жөні</th><th>Топ</th><th>Логин</th><th>Соңғы кіруі</th><th></th></tr></thead><tbody>${rows.map(s => `<tr><td>${esc(s.surname)} ${esc(s.name)}</td><td>${esc(s.group)}</td><td>${esc(s.login)}</td><td>${date(s.lastSeen)}</td><td class="acts"><button class="btn small ghost" data-a="edit" data-l="${esc(s.login)}">Өзгерту</button><button class="btn small ghost" data-a="pass" data-l="${esc(s.login)}">Жаңа құпиясөз</button><button class="btn small ghost bad" data-a="del" data-l="${esc(s.login)}">Жою</button></td></tr>`).join('')}</tbody></table></div>` : '<div class="empty"><p>Әзірге студент жоқ. Мұнда тек сіздің тесттеріңіздің топтарындағы студенттер шығады. Тестке топ қосып, студенттерге сайт сілтемесін беріңіз.</p></div>'}`;
        document.getElementById('g').onchange = e => { g = e.target.value; draw(); };
        view().querySelectorAll('[data-a]').forEach(b => b.onclick = async () => {
          const s = r.students.find(x => x.login === b.dataset.l), who = s.surname + ' ' + s.name;
          if (b.dataset.a === 'edit') {
            const x = await UI.dialog(`<h2>Студентті өзгерту</h2>${App.field('Тегі', 'surname', `maxlength="40" value="${esc(s.surname)}"`)}${App.field('Аты', 'name', `maxlength="40" value="${esc(s.name)}"`)}${App.field('Топ', 'group', `maxlength="30" value="${esc(s.group)}"`)}`, [{ t: 'Болдырмау', v: null, c: 'ghost' }, { t: 'Сақтау', v: 'ok' }]);
            if (x) busy(b, async () => { const u = await API.call('tUpdateStudent', Object.assign({ target: s.login }, x.f)); toast(u.visible === false ? 'Сақталды. Студенттің жаңа тобы сіздің тесттеріңізде жоқ, сондықтан ол тізімнен шықты.' : 'Сақталды.'); students(); });
          } else if (b.dataset.a === 'pass') {
            if (!await UI.confirm('Жаңа құпиясөз берілсін бе?', `${who} ескі құпиясөзбен кіре алмайды.`, 'Беру')) return;
            const p = Array.from(crypto.getRandomValues(new Uint8Array(8)), x => 'abcdefghjkmnpqrstuvwxyz23456789'[x % 31]).join('');
            busy(b, async () => { await API.call('tResetPass', { target: s.login, hash: API.hash(s.login, p) }); await UI.dialog(`<h2>Жаңа құпиясөз</h2><p>${esc(who)}, логин: <b>${esc(s.login)}</b></p><p class="code">${p}</p><p>Бұл терезе жабылған соң құпиясөз қайта көрсетілмейді.</p>`, [{ t: 'Жабу', v: 'ok' }]); });
          } else if (await UI.confirm('Студентті жоясыз ба?', `${who} аккаунты мен камера фотолары жойылады. Тест нәтижелері статистикада қалады.`, 'Жою', true)) busy(b, async () => { await API.call('tDeleteStudent', { target: s.login }); toast('Студент жойылды.'); students(); });
        });
      };
      draw();
    });
  }
  window.Teacher = { open, canLeave };
})();
