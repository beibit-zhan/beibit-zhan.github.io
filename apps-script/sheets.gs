/** Google Sheets сақтау қабаты */
const ZW = '\u200B'; // формулаға айналмауы үшін =, +, -, @ алдына қойылады

function doGet() { return json_({ ok: true, service: 'Тест платформасы' }); }

function doPost(e) {
  const lock = LockService.getScriptLock();
  try {
    lock.waitLock(30000);
    return json_(Core.create(db_(), sha256)(JSON.parse(e.postData.contents)));
  } catch (err) {
    return json_({ error: String(err.message || err) });
  } finally { SpreadsheetApp.flush(); lock.releaseLock(); }
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** Бір рет қолмен іске қосыңыз: парақтар мен оқытушының шақыру коды жасалады */
function setup() {
  Object.keys(Core.SCHEMA).forEach(sheet_);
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
    now: () => Date.now(), uuid: () => Utilities.getUuid(), secret: secret_, teacherCode: teacherCode_
  };
}
