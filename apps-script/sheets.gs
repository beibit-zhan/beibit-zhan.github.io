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
