// =====================================================================
//  Камерасыз прокторинг: беттен / толық экраннан шығуды санау
//  Proctor.start({ strict, max, n, sec, end, onTick, onLeave, onReturn, onEnd }) → { stop(), report() }
//    strict — толық экран міндетті, max рет шықса немесе уақыт бітсе onEnd шақырылады
//    strict емес — тек санайды
//  Камера бөлек: camera.js. Микрофон мен экран суреті қолданылмайды.
// =====================================================================
(function () {
  const BLUR_MS = 1500; // бет көрініп тұрып, фокус бұдан қысқа жоғалса (хабарлама т.б.) саналмайды
  const fsEl = () => document.fullscreenElement || document.webkitFullscreenElement || null;
  const root = document.documentElement;
  const fsRequest = root.requestFullscreen || root.webkitRequestFullscreen;

  // Батырма басылғанда ғана шақыруға болады. true — толық экран қосылды
  async function enterFullscreen() {
    if (!fsRequest) return false;
    // Кейбір браузерде сұраныс жауапсыз қалады, сондықтан 1,5 с қана күтеміз
    try { await Promise.race([fsRequest.call(root), new Promise(r => setTimeout(r, 1500))]); } catch (e) { }
    return !!fsEl();
  }
  function exitFullscreen() {
    if (!fsEl()) return;
    try { const r = (document.exitFullscreen || document.webkitExitFullscreen).call(document); if (r && r.catch) r.catch(() => { }); } catch (e) { }
  }

  function start(o) {
    let n = o.n || 0, sec = o.sec || 0, since = null, counted = false, over = false;
    const needFs = !!(o.strict && o.fullscreen);
    const report = () => ({ n, sec: Math.round(sec + (since && counted ? (Date.now() - since) / 1000 : 0)) });

    function end(reason) {
      if (over) return;
      const r = report(); stop();
      o.onEnd && o.onEnd(reason, r);
    }
    function count() {
      counted = true; n++;
      o.onLeave && o.onLeave(report());
      if (o.strict && n >= o.max) end('exit');
    }
    function check() {
      if (over) return;
      const hidden = document.hidden, noFs = needFs && !fsEl();
      const away = hidden || noFs || !document.hasFocus();
      if (away) {
        if (!since) { since = Date.now(); counted = false; }
        if (!counted && (hidden || noFs || Date.now() - since > BLUR_MS)) count();
      } else if (since) {
        if (!counted && Date.now() - since > BLUR_MS) count();
        if (over) return;
        if (counted) sec += (Date.now() - since) / 1000;
        const was = counted; since = null; counted = false;
        if (was && o.onReturn) o.onReturn(report());
      }
    }
    function tick() {
      check();
      if (over) return;
      if (o.end && Date.now() >= o.end) { end('time'); return; }
      o.onTick && o.onTick(report(), o.end ? Math.max(0, o.end - Date.now()) : null);
    }
    const block = (e) => e.preventDefault();
    const blocked = ['copy', 'cut', 'contextmenu', 'dragstart'];
    const guard = (e) => { if (o.strict) { e.preventDefault(); e.returnValue = ''; } };

    document.addEventListener('visibilitychange', check);
    ['fullscreenchange', 'webkitfullscreenchange'].forEach((x) => document.addEventListener(x, check));
    window.addEventListener('blur', check); window.addEventListener('focus', check);
    window.addEventListener('beforeunload', guard);
    blocked.forEach((x) => document.addEventListener(x, block));
    const iv = setInterval(tick, 500);

    function stop() {
      if (over) return;
      over = true; clearInterval(iv);
      document.removeEventListener('visibilitychange', check);
      ['fullscreenchange', 'webkitfullscreenchange'].forEach((x) => document.removeEventListener(x, check));
      window.removeEventListener('blur', check); window.removeEventListener('focus', check);
      window.removeEventListener('beforeunload', guard);
      blocked.forEach((x) => document.removeEventListener(x, block));
    }
    tick();
    return { stop, report };
  }

  window.Proctor = { start, enterFullscreen, exitFullscreen, canFullscreen: !!fsRequest, isFullscreen: () => !!fsEl() };
})();
