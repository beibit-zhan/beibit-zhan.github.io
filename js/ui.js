// Ортақ көмекші функциялар
(function () {
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const root = () => document.getElementById('app');
  let toastT;
  function toast(msg, bad) {
    const t = document.getElementById('toast'); t.textContent = msg; t.className = 'show' + (bad ? ' bad' : '');
    clearTimeout(toastT); toastT = setTimeout(() => t.className = '', bad ? 6000 : 3000);
  }
  // Батырма басылғанда: қосарланған басуды бұғаттайды, қатені көрсетеді
  async function busy(btn, fn) {
    if (btn && btn.disabled) return;
    if (btn) { btn.disabled = true; btn.classList.add('busy'); }
    try { return await fn(); } catch (e) { console.warn(e); toast(e.message, true); }
    finally { if (btn) { btn.disabled = false; btn.classList.remove('busy'); } }
  }
  // Диалог: батырма мәнін қайтарады, Esc → null
  function dialog(html, buttons, onOpen) {
    return new Promise(res => {
      const d = document.createElement('dialog');
      d.innerHTML = `<form method="dialog">${html}<div class="row end">${buttons.map(b => `<button type="${b.v === null ? 'button' : 'submit'}" class="btn ${b.c || ''}" data-v="${esc(b.v)}" ${b.v === null ? 'data-x' : ''}>${esc(b.t)}</button>`).join('')}</div></form>`;
      document.body.appendChild(d);
      const close = v => { const f = Object.fromEntries(new FormData(d.querySelector('form'))); d.close(); d.remove(); res(v === null ? null : { v, f }); };
      d.addEventListener('cancel', e => { e.preventDefault(); close(null); });
      d.querySelector('[data-x]') && d.querySelector('[data-x]').addEventListener('click', () => close(null));
      d.querySelector('form').addEventListener('submit', e => { e.preventDefault(); close(e.submitter ? e.submitter.dataset.v : 'ok'); });
      d.showModal(); onOpen && onOpen(d);
    });
  }
  const confirm = (title, body, ok, danger) => dialog(`<h2>${esc(title)}</h2><p>${esc(body)}</p>`, [{ t: 'Болдырмау', v: null, c: 'ghost' }, { t: ok, v: 'ok', c: danger ? 'danger' : '' }]).then(Boolean);
  const date = s => { const d = new Date(s); return s && !isNaN(d) ? d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'; };
  const loading = () => { root().innerHTML = '<div class="loading" role="status">Жүктелуде…</div>'; };
  const REASON = { exit: 'Беттен шыққаны үшін тоқтатылды', time: 'Уақыт бітті' };
  function download(data, name, type) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000); }
  window.UI = { download, esc, root, toast, busy, dialog, confirm, date, loading, REASON };
})();
