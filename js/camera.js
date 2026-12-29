// =====================================================================
//  Камера прокторингі: фото түсіру және бет тану. Видео жазылмайды және жіберілмейді:
//  кадрды студенттің браузері өзі тексереді (vendor/mediapipe), серверге тек шағын фото кетеді.
// =====================================================================
var CamWatch = function (o) {
  // Күйді уақытпен тексереді: step(секунд, бет саны) → 'noface' | 'many' | ''
  o = Object.assign({ noface: 6, many: 3, calm: 3, again: 60 }, o);
  let kind = '', since = 0, told = -1, ok = 0;
  return {
    step(t, faces) {
      const now = faces === 0 ? 'noface' : faces > 1 ? 'many' : '';
      if (!now) { if (!ok) ok = t; if (t - ok >= o.calm) { kind = ''; told = -1; } return ''; } // бір-екі кадрға ғана түзелсе, жаңа белгі болмайды
      ok = 0;
      if (now !== kind) { kind = now; since = t; told = -1; return ''; }
      if (t - since < o[now] || (told >= 0 && t - told < o.again)) return '';
      told = t; return now;
    },
    reset() { kind = ''; told = -1; ok = 0; }
  };
};
// Телефон: соңғы 3 тексерудің 2-еуінде көрінсе — белгі. Көрініп тұрса, минут сайын; 3 рет көрінбесе, келесісі жаңа белгі
CamWatch.phone = function (again) {
  let seen = [], told = -1;
  return (t, hit) => {
    seen = seen.concat(!!hit).slice(-3); const n = seen.filter(Boolean).length;
    if (!n && seen.length === 3) told = -1;
    if (n < 2 || !hit || (told >= 0 && t - told < (again || 60))) return false;
    told = t; return true;
  };
};
if (typeof module !== 'undefined') module.exports = CamWatch;
else (function () {
  const LABEL = { start: 'Тест басы', random: 'Кездейсоқ сәт', exit: 'Беттен шықты', noface: 'Бет көрінбеді', many: 'Кадрда бірнеше адам', phone: 'Телефон көрінді', off: 'Камера өшіп қалды', nomodel: 'Бет тану қосылмады', nophone: 'Телефон тану қосылмады' };
  const BASE = new URL('vendor/mediapipe/', document.baseURI).href;
  let stream = null, video = null, detector = null, loading = null, canvas = null, files = null, finder = null, finding = null, cost = 0;

  function why(e) {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return 'Бұл браузерде камера істемейді. Сайтты Chrome немесе Safari-де ашыңыз.';
    return { NotAllowedError: 'Камераға рұқсат берілмеген. Мекенжай жолағындағы баптаудан камераға рұқсат беріп, қайталаңыз.', NotFoundError: 'Камера табылмады.', NotReadableError: 'Камераны басқа бағдарлама қолданып тұр. Оны жауып, қайталаңыз.' }[e && e.name] || 'Камера қосылмады. Қайталап көріңіз.';
  }
  async function open() {
    if (live()) return video;
    stop();
    let s;
    try { s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } } }); }
    catch (e) { throw new Error(why(e)); }
    stream = s; video = document.createElement('video');
    video.muted = true; video.playsInline = true; video.autoplay = true; video.setAttribute('playsinline', ''); video.setAttribute('aria-label', 'Сіздің камераңыз');
    video.srcObject = s; video.play().catch(() => { });
    return video;
  }
  const live = () => !!stream && stream.getVideoTracks().some(t => t.readyState === 'live' && !t.muted);
  const ready = () => live() && video.readyState >= 2 && video.videoWidth > 0;
  function stop() { if (stream) stream.getTracks().forEach(t => t.stop()); if (video) { video.srcObject = null; video.remove(); } stream = video = null; }

  // Бет тану моделі. Жүктелмесе, тест фотомен жалғаса береді
  function model() {
    return loading || (loading = (async () => {
      const V = await import(BASE + 'vision_bundle.js'); files = await V.FilesetResolver.forVisionTasks(BASE.replace(/\/$/, ''));
      detector = await V.FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: BASE + 'face.tflite', delegate: 'CPU' }, runningMode: 'VIDEO', minDetectionConfidence: 0.5 });
      phoneModel(); // фонда жүктеле береді, тест басталуын күттірмейді
      return true;
    })().catch(e => { console.warn('Бет тану қосылмады:', e); loading = null; return false; }));
  }
  // Телефон тану моделі (4,6 МБ)
  function phoneModel() {
    return finding || (finding = (async () => {
      const V = await import(BASE + 'vision_bundle.js'); files = files || await V.FilesetResolver.forVisionTasks(BASE.replace(/\/$/, ''));
      finder = await V.ObjectDetector.createFromOptions(files, { baseOptions: { modelAssetPath: BASE + 'object.tflite', delegate: 'CPU' }, runningMode: 'VIDEO', scoreThreshold: 0.3, maxResults: 1, categoryAllowlist: ['cell phone'] });
      return true;
    })().catch(e => { console.warn('Телефон тану қосылмады:', e); finding = null; return false; }));
  }
  // Кадрда телефон бар ма; null — қазір тексеру мүмкін емес
  function phone() {
    if (!finder || !ready() || document.hidden) return null;
    try { const t = performance.now(); stamp = Math.max(stamp + 1, t); const r = finder.detectForVideo(video, stamp).detections.length > 0; cost = performance.now() - t; return r; } catch (e) { console.warn(e); return null; }
  }
  let stamp = 0;
  // Беттер саны; -1 — қазір тексеру мүмкін емес
  function faces() {
    if (!detector || !ready() || document.hidden) return -1;
    try { stamp = Math.max(stamp + 1, performance.now()); return detector.detectForVideo(video, stamp).detections.length; } catch (e) { console.warn(e); return -1; }
  }
  function snap() {
    if (!ready()) return '';
    canvas = canvas || document.createElement('canvas');
    let w = 320, img = '';
    for (const q of [0.6, 0.45, 0.3]) {
      canvas.width = w; canvas.height = Math.round(w * video.videoHeight / video.videoWidth);
      canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
      img = canvas.toDataURL('image/jpeg', q); if (img.length < 40000) return img; w -= 40;
    }
    return img.length < 45000 ? img : '';
  }

  /** Тест кезіндегі бақылау. o: { attemptId, st, elapsed(), left, onFlag(kind) }. st.ev мен st.shots браузерде сақталады */
  function watch(o) {
    const w = CamWatch(), p = CamWatch.phone(), st = o.st, queue = []; let next = 0; let over = false, sending = false, down = 0, retry = 0;
    const times = [0, 1, 2].map(i => o.elapsed() + o.left / 1000 * (i + 0.15 + Math.random() * 0.7) / 3);
    async function pump() {
      if (sending) return; sending = true;
      while (queue.length) {
        for (let k = 0; k < 3; k++) { try { await API.call('photo', queue[0]); break; } catch (e) { if (!e.network) break; await new Promise(r => setTimeout(r, 3000 * (k + 1))); } }
        queue.shift();
      }
      sending = false;
    }
    function shoot(kind) {
      if ((st.shots = st.shots || 0) >= 24) return;
      const img = snap(); if (!img) return;
      st.shots++; queue.push({ attemptId: o.attemptId, kind, sec: o.elapsed(), img }); pump();
    }
    function flag(kind) { st.ev.push([o.elapsed(), kind]); shoot(kind); o.onFlag(kind); }
    function tick() {
      if (over) return;
      const t = o.elapsed();
      if (!live()) { // камера өшсе: 5 с күтіп белгілейміз, содан кейін қайта қосып көреміз
        if (document.hidden) return;
        if (!down) down = t; if (t - down === 0 || t - down < 5) return;
        if (!retry) flag('off');
        if (retry++ % 10 === 0 && (!stream || stream.getVideoTracks().every(x => x.readyState === 'ended'))) open().then(v => over ? stop() : o.onVideo && o.onVideo(v)).catch(() => { });
        return;
      }
      down = retry = 0;
      if (times.length && t >= times[0] && !document.hidden) { times.shift(); shoot('random'); }
      const n = faces(); if (n < 0) return;
      const k = w.step(t, n); if (k) flag(k);
      if (t < next) return; // телефонды 2 с сайын, баяу құрылғыда сирегірек іздейміз: бет қатып қалмасын
      const hit = phone(); if (hit === null) return;
      next = t + Math.min(8, Math.max(2, Math.round(cost / 100))); if (p(t, hit)) flag('phone');
    }
    shoot('start'); model().then(ok => { if (!ok && !over && !st.ev.some(e => e[1] === 'nomodel')) flag('nomodel'); });
    phoneModel().then(ok => { if (!ok && !over && !st.ev.some(e => e[1] === 'nophone')) st.ev.push([o.elapsed(), 'nophone']); });
    const iv = setInterval(tick, 1000);
    return { shoot, stop() { over = true; clearInterval(iv); stop(); } }; // кезектегі фотолар жіберіліп бітеді
  }
  window.Camera = { open, stop, model, faces, ready, watch, LABEL };
})();
