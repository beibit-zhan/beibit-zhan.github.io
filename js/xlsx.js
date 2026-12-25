// Сұрақтардың Excel үлгісі (.xlsx) және толтырылған файлды оқу. Сыртқы кітапхана қолданылмайды.
var Xlsx = (function () {
  const HEAD = ['Бөлім', 'Сұрақ', 'A', 'B', 'C', 'D', 'E', 'Дұрыс жауап', 'Балл'];
  const HELP = [
    ['Толтыру нұсқаулығы'],
    ['1. «Сұрақтар» парағын толтырыңыз. Бір жол — бір сұрақ. Баған атауларын өзгертпеңіз.'],
    ['2. Бөлім: бос қалса, алдыңғы жолдың бөлімі алынады.'],
    ['3. A–E: 5 жауап нұсқасы. Нұсқа азырақ болса, қалған баған бос тұра береді (кемінде екеуі керек).'],
    ['4. Дұрыс жауап: әрпін жазыңыз, мысалы B. Бірнешеу болса: A, C.'],
    ['5. Балл: бос қалса, 1 балл.'],
    ['6. Файлды .xlsx түрінде сақтап, сайттағы «Excel-ден қосу» батырмасымен жүктеңіз.'],
    [], ['Мысал (бұл парақ сайтқа жүктелмейді):'], HEAD,
    ['Желілер', 'LAN деген не?', 'Жергілікті желі', 'Ғаламдық желі', 'Браузер', 'Файл', 'Принтер', 'A', '1'],
    ['', 'Қайсысы браузер?', 'Chrome', 'Excel', 'Firefox', 'Word', 'Paint', 'A, C', '2']
  ];

  // ---------- ZIP ----------
  const TABLE = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
  const crc = b => { let c = ~0; for (const x of b) c = TABLE[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  function zip(files) {
    const enc = new TextEncoder(), out = [], dir = []; let pos = 0;
    Object.keys(files).forEach(name => {
      const n = enc.encode(name), d = enc.encode(files[name]);
      const h = new DataView(new ArrayBuffer(26)); // екі тақырыпқа ортақ бөлік
      h.setUint16(0, 20, true); h.setUint16(2, 0x0800, true); h.setUint16(8, 0x21, true);
      h.setUint32(10, crc(d), true); h.setUint32(14, d.length, true); h.setUint32(18, d.length, true); h.setUint16(22, n.length, true);
      const com = new Uint8Array(h.buffer), at = new Uint8Array(4); new DataView(at.buffer).setUint32(0, pos, true);
      out.push(new Uint8Array([0x50, 0x4B, 3, 4]), com, n, d);
      dir.push(new Uint8Array([0x50, 0x4B, 1, 2, 20, 0]), com, new Uint8Array(10), at, n);
      pos += 30 + n.length + d.length;
    });
    const size = dir.reduce((s, x) => s + x.length, 0), e = new DataView(new ArrayBuffer(22)), cnt = Object.keys(files).length;
    e.setUint32(0, 0x06054B50, true); e.setUint16(8, cnt, true); e.setUint16(10, cnt, true); e.setUint32(12, size, true); e.setUint32(16, pos, true);
    const all = out.concat(dir, new Uint8Array(e.buffer)), res = new Uint8Array(pos + size + 22); let o = 0;
    all.forEach(x => { res.set(x, o); o += x.length; });
    return res;
  }
  // → name => Promise<мәтін | null>
  function unzip(buf) {
    const v = new DataView(buf), u = new Uint8Array(buf), dec = new TextDecoder(); let e = buf.byteLength - 22;
    while (e >= 0 && v.getUint32(e, true) !== 0x06054B50) e--;
    if (e < 0) throw new Error('Бұл .xlsx файл емес. Excel-де «Басқаша сақтау → Excel Workbook (.xlsx)» таңдаңыз.');
    const map = {}; let p = v.getUint32(e + 16, true);
    for (let i = v.getUint16(e + 10, true); i > 0; i--) {
      const n = v.getUint16(p + 28, true);
      map[dec.decode(u.subarray(p + 46, p + 46 + n))] = { method: v.getUint16(p + 10, true), size: v.getUint32(p + 20, true), at: v.getUint32(p + 42, true) };
      p += 46 + n + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    }
    return async name => {
      const f = map[name]; if (!f) return null;
      const s = f.at + 30 + v.getUint16(f.at + 26, true) + v.getUint16(f.at + 28, true), d = u.subarray(s, s + f.size);
      const t = f.method ? await new Response(new Blob([d]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text() : dec.decode(d);
      return t.replace(/<(\/?)[A-Za-z]\w*:/g, '<$1'); // «x:row» → «row»
    };
  }

  // ---------- жазу ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"', XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const row = (r, i, st) => `<row r="${i + 1}">${r.map((c, k) => c === '' ? '' : `<c r="${String.fromCharCode(65 + k)}${i + 1}" s="${st}" t="inlineStr"><is><t xml:space="preserve">${esc(c)}</t></is></c>`).join('')}</row>`;
  // Бағандар мәтін пішімінде: әйтпесе Excel «1/2» жауабын датаға айналдырады
  const cols = w => `<cols>${w.map((x, i) => `<col min="${i + 1}" max="${i + 1}" width="${x}" style="1" customWidth="1"/>`).join('')}</cols>`;
  function template() {
    const rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', pk = 'http://schemas.openxmlformats.org/package/2006/', ct = 'application/vnd.openxmlformats-officedocument.spreadsheetml.';
    return zip({
      '[Content_Types].xml': `${XML}<Types xmlns="${pk}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${ct}sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${ct}worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="${ct}worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="${ct}styles+xml"/></Types>`,
      '_rels/.rels': `${XML}<Relationships xmlns="${pk}relationships"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
      'xl/workbook.xml': `${XML}<workbook ${NS} xmlns:r="${rel}"><sheets><sheet name="Сұрақтар" sheetId="1" r:id="rId1"/><sheet name="Нұсқаулық" sheetId="2" r:id="rId2"/></sheets></workbook>`,
      'xl/_rels/workbook.xml.rels': `${XML}<Relationships xmlns="${pk}relationships"><Relationship Id="rId1" Type="${rel}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="${rel}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="${rel}/styles" Target="styles.xml"/></Relationships>`,
      'xl/styles.xml': `${XML}<styleSheet ${NS}><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1C2340"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="49" fontId="1" fillId="2" borderId="0" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1"/><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs></styleSheet>`,
      'xl/worksheets/sheet1.xml': `${XML}<worksheet ${NS}><sheetViews><sheetView tabSelected="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>${cols([20, 50, 22, 22, 22, 22, 22, 15, 8])}<sheetData>${row(HEAD, 0, 2)}</sheetData></worksheet>`,
      'xl/worksheets/sheet2.xml': `${XML}<worksheet ${NS}>${cols([20, 30, 20, 20, 20, 20, 20, 15, 8])}<sheetData>${HELP.map((r, i) => row(r, i, r === HEAD ? 2 : 3)).join('')}</sheetData></worksheet>`
    });
  }

  // ---------- оқу ----------
  const plain = s => s.replace(/&#x([\da-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d)).replace(/&(lt|gt|quot|apos|amp);/g, (_, k) => ({ lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[k])).replace(/_x000D_/g, '').replace(/\r\n?/g, '\n');
  const attr = (s, n) => { const m = new RegExp('(?:^|[\\s:])' + n + '\\s*=\\s*"([^"]*)"').exec(s); return m ? plain(m[1]) : ''; };
  const texts = s => plain((s.replace(/<rPh[\s\S]*?<\/rPh>/g, '').match(/<t(?:\s[^>]*)?>[\s\S]*?<\/t>/g) || []).map(t => t.replace(/<[^>]*>/g, '')).join(''));
  // → парақтар тізімі, әр парақ: [{ n: жол нөмірі, cells: { A: мәтін } , dates: ['C'] }]
  async function sheets(buf) {
    const get = unzip(buf), book = await get('xl/workbook.xml');
    if (!book) throw new Error('Файл Excel кітабы емес. .xlsx түрінде сақтап, қайта көріңіз.');
    const rels = {}; ((await get('xl/_rels/workbook.xml.rels')) || '').replace(/<Relationship\s([^>]*)>/g, (_, a) => { const t = attr(a, 'Target'); rels[attr(a, 'Id')] = t[0] === '/' ? t.slice(1) : 'xl/' + t; });
    const shared = (((await get('xl/sharedStrings.xml')) || '').match(/<si>[\s\S]*?<\/si>|<si\/>/g) || []).map(texts);
    const xfs = /<cellXfs[\s\S]*?<\/cellXfs>/.exec((await get('xl/styles.xml')) || ''), fmt = xfs ? (xfs[0].match(/<xf\s[^>]*>/g) || []).map(x => +attr(x, 'numFmtId')) : [];
    const res = [];
    for (const s of book.match(/<sheet\s[^>]*>/g) || []) {
      const xml = await get(rels[attr(s, 'id')]); if (!xml) continue;
      let n = 0;
      res.push([...xml.matchAll(/<row(\s[^>]*)?>([\s\S]*?)<\/row>/g)].map(m => {
        n = +attr(m[1] || '', 'r') || n + 1; const r = { n, cells: {}, dates: [] }; let k = 0;
        for (const c of m[2].matchAll(/<c(\s[^>]*?)?(?:\/>|>([\s\S]*?)<\/c>)/g)) {
          const a = c[1] || '', col = attr(a, 'r').replace(/\d+/g, '') || String.fromCharCode(65 + k), t = attr(a, 't'), body = c[2] || ''; k = col.charCodeAt(col.length - 1) - 64;
          const vm = /<v(?:\s[^>]*)?>([\s\S]*?)<\/v>/.exec(body), v = vm ? plain(vm[1]) : '', f = fmt[+attr(a, 's')] || 0;
          let out = t === 's' ? shared[+v] || '' : t === 'inlineStr' ? texts(body) : t === 'b' ? (v === '1' ? 'TRUE' : 'FALSE') : v;
          if (v !== '' && (!t || t === 'n')) {
            if ((f >= 14 && f <= 22) || (f >= 45 && f <= 47)) r.dates.push(col);
            out = f === 9 || f === 10 ? +(v * 100).toPrecision(12) + '%' : String(+(+v).toPrecision(15));
          }
          r.cells[col] = out.trim();
        }
        return r;
      }));
    }
    return res;
  }

  const CYR = { 'А': 'A', 'В': 'B', 'С': 'C', 'Д': 'D', 'Е': 'E', 'Ф': 'F' };
  const key = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
  // → { sections: [{ name, questions: [{ text, options, correct, points }] }], errors, count }
  async function read(buf) {
    let head, rows;
    for (const s of await sheets(buf)) {
      const i = s.findIndex(r => { const v = Object.values(r.cells).map(key); return v.includes('сұрақ') && v.includes('дұрыс жауап'); });
      if (i >= 0) { head = s[i]; rows = s.slice(i + 1); break; }
    }
    if (!head) throw new Error('«Сұрақ» және «Дұрыс жауап» бағандары табылмады. Сайттан жүктелген үлгіні толтырыңыз.');
    const col = {}; Object.keys(head.cells).forEach(c => { const k = head.cells[c].trim().toUpperCase(); col[k.length === 1 ? CYR[k] || k : key(k)] = c; });
    const sections = [], errors = []; let name = '', count = 0;
    rows.forEach(r => {
      const at = k => (col[k] && r.cells[col[k]]) || '', err = m => errors.push(`${r.n}-жол: ${m}`);
      if (at('бөлім')) name = at('бөлім').slice(0, 100).trim();
      const text = at('сұрақ'), letters = 'ABCDEF'.split('').filter(l => at(l)), right = at('дұрыс жауап');
      if (!text && !letters.length && !right) return;
      count++;
      const bad = letters.filter(l => r.dates.includes(col[l]));
      const marks = Array.from(new Set(right.toUpperCase().split(/[\s,;.+/]+/).filter(Boolean).flatMap(x => /^[A-FАВСДЕФ]+$/.test(x) ? x.split('') : [x]).map(x => CYR[x] || x)));
      const pts = at('балл'), points = pts ? Number(pts.replace(',', '.')) : 1;
      if (!text) return err('сұрақ мәтіні бос');
      if (letters.length < 2) return err('кемінде екі жауап керек');
      if (bad.length) return err(`${bad.join(', ')} жауабын Excel датаға айналдырған. Ұяшық пішімін «Мәтін» қылып, қайта жазыңыз`);
      if (!marks.length) return err('дұрыс жауап көрсетілмеген');
      const no = marks.find(m => !letters.includes(m));
      if (no) return err(/^[A-F]$/.test(no) ? `дұрыс жауап ${no}, бірақ ${no} бағаны бос` : `дұрыс жауап «${no}» түсініксіз, жауап бағанының әрпін жазыңыз (A–E)`);
      if (!Number.isInteger(points) || points < 1 || points > 100) return err('балл 1 мен 100 арасындағы бүтін сан болсын');
      let s = sections.find(x => key(x.name) === key(name)); if (!s) sections.push(s = { name, questions: [] });
      s.questions.push({ text, options: letters.map(at), correct: marks.map(m => letters.indexOf(m)).sort(), points });
    });
    return { sections, errors, count };
  }
  return { template, read, zip };
})();
if (typeof module !== 'undefined') module.exports = Xlsx;
