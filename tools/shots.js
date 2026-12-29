// Нұсқаулық скриншоттары мен PDF: node tools/shots.js [img|pdf]
// Уақытша жергілікті сервер мен Edge (headless) қолданады; деректер ойдан алынған, нақты серверге сұраныс кетпейді.
const { spawn } = require('child_process'), fs = require('fs'), os = require('os'), path = require('path'), http = require('http');
const ROOT = path.join(__dirname, '..'), PORT = 8799, DBG = 9333, W = ms => new Promise(r => setTimeout(r, ms));
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.jpg': 'image/jpeg' };
const srv = http.createServer((q, s) => { const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, d) => { s.writeHead(e ? 404 : 200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); s.end(d); }); });
const SETUP = `(async()=>{ window.W=ms=>new Promise(r=>setTimeout(r,ms)); window.$$=(s,t)=>[...document.querySelectorAll(s)].filter(e=>!t||e.textContent.trim().startsWith(t));
const T={users:[],tests:[],questions:[],attempts:[]},c=v=>JSON.parse(JSON.stringify(v));let shift=0,P=[];
const db={all:t=>T[t],insert:(t,o)=>T[t].push(c(o)),update:(t,o)=>{const k=t==='users'?'login':'id';T[t][T[t].findIndex(x=>x[k]===o[k])]=c(o)},replaceWhere:(t,p,a)=>{T[t]=T[t].filter(x=>!p(x)).concat(c(a))},now:()=>Date.now()+shift,uuid:()=>crypto.randomUUID(),secret:()=>'s',teacherCode:()=>'C',photos:{add:o=>P.push(o),count:id=>P.filter(p=>p.attemptId===id).length,list:id=>P.filter(p=>p.attemptId===id),remove:f=>{P=P.filter(p=>!f(p))}}};
const h=Core.create(db,sha256),rf=window.fetch;window.fetch=async(u,o)=>String(u).includes('script.google')?{json:async()=>{try{return c(h(JSON.parse(o.body)))}catch(e){return{error:e.message}}}}:rf(u,o);
const H=l=>API.hash(l,'x');window.as=async l=>{await API.enter('login',{login:l,hash:H(l)});App.render();await W(300)};
await API.enter('register',{role:'teacher',code:'C',surname:'Серікова',name:'Айгүл',login:'aigul',hash:H('aigul')});
const Q=[['n','Қай құрылғы компьютерлерді бір желіге қосады?',['Коммутатор','Сканер','Монитор','Колонка','Принтер'],[0]],['n','Қайсысы браузер?',['Chrome','Excel','Firefox','Word','Paint'],[0,2]],['n','LAN деген не?',['Жергілікті желі','Ғаламдық желі','Бағдарлама','Файл түрі','Вирус'],[0]],['k','=СУММ функциясы не істейді?',['Қосады','Көбейтеді','Бөледі','Санайды','Сұрыптайды'],[0]],['k','Кестедегі баған қалай белгіленеді?',['Әріппен','Түспен','Суретпен','Нүктемен','Белгіленбейді'],[0]]];
window.tid=(await API.call('tSaveTest',{test:{title:'Информатика: аралық тест',status:'open',groups:['А-9-26-2','ЕТ-9-26'],minutes:20,pass:50,attempts:1,pick:4,sections:[{id:'n',name:'Желілер'},{id:'k',name:'Кестелер'}],questions:Q.map(q=>({sec:q[0],text:q[1],options:q[2],correct:q[3]}))}})).id;
const ok=window.OK=['Коммутатор','Chrome','Firefox','Жергілікті желі','Қосады','Әріппен'];
for(const [l,s,n,g,miss,ex] of [['st1','Асанов','Дәурен','А-9-26-2',1,0],['st2','Бекова','Мадина','А-9-26-2',0,1],['st3','Омаров','Ержан','ЕТ-9-26',2,2],['st4','Қасымова','Аружан','ЕТ-9-26',1,0]]){
 await API.enter('register',{surname:s,name:n,group:g,login:l,hash:H(l)});const a=(await API.call('start',{testId:tid})).attempt;shift+=60000*7;
 await API.call('submit',{attemptId:a.id,exits:ex,away:ex*9,answers:a.questions.map((q,i)=>i<miss?[q.options.findIndex(o=>!ok.includes(o))]:q.options.map((o,k)=>ok.includes(o)?k:-1).filter(k=>k>=0))});}
await API.enter('register',{surname:'Сәрсенов',name:'Нұрлан',group:'А-9-26-2',login:'nurlan',hash:H('nurlan')});
API.set(null);App.render();return 1})()`;
const REG = v => `(async()=>{const f=document.getElementById('f');for(const [k,x] of Object.entries(${JSON.stringify(v)}))f.elements[k].value=x;document.activeElement.blur();})()`;
// Камера скриншоттарындағы адамдар салынған: нақты адамның фотосы қолданылмайды
const DRAW = `window.pic=(ppl,phone)=>{const c=document.createElement('canvas');c.width=640;c.height=480;const x=c.getContext('2d');x.fillStyle='#dfe5ee';x.fillRect(0,0,640,480);x.fillStyle='#cdd6e3';x.fillRect(0,400,640,80);x.fillStyle='#f4f7fb';x.fillRect(440,40,150,170);x.fillStyle='#b9c9de';x.fillRect(452,52,126,146);x.fillStyle='#f4f7fb';x.fillRect(511,52,8,146);
for(const [px,shirt,hair,sk,s] of ppl){x.save();x.translate(px,260);x.scale(s,s);x.fillStyle=shirt;x.beginPath();x.ellipse(0,250,150,140,0,Math.PI,0);x.fill();x.fillRect(-150,249,300,60);x.fillStyle=sk;x.fillRect(-26,70,52,60);x.fillStyle=hair;x.beginPath();x.arc(0,-18,86,0,7);x.fill();x.fillStyle=sk;x.beginPath();x.ellipse(0,10,70,84,0,0,7);x.fill();x.fillStyle=hair;x.beginPath();x.ellipse(0,-60,72,34,0,Math.PI,0);x.fill();x.fillStyle='#2b2f3a';for(const e of [-26,26]){x.beginPath();x.arc(e,4,7,0,7);x.fill()}x.strokeStyle='#8a4b3c';x.lineWidth=5;x.lineCap='round';x.beginPath();x.arc(0,34,20,.4,2.74);x.stroke();x.restore()}
if(phone){x.save();x.translate(455,300);x.rotate(.08);x.fillStyle='#e2b08c';x.beginPath();x.ellipse(10,120,56,60,0,0,7);x.fill();x.fillStyle='#1b1e27';x.beginPath();x.roundRect(-52,-110,104,210,16);x.fill();x.fillStyle='#343a49';x.beginPath();x.roundRect(-42,-100,40,56,10);x.fill();x.fillStyle='#8fa3c0';for(const y of [-86,-60]){x.beginPath();x.arc(-22,y,9,0,7);x.fill()}x.fillStyle='#e2b08c';for(const y of [20,48,76]){x.beginPath();x.roundRect(28,y,40,20,10);x.fill()}x.restore()}
return c};window.MAN=[290,'#3b6ea5','#2a211d','#e2b08c',1];`;
const IMG = [
  ['s1', `(async()=>{$$('[data-m=register]')[0].click();await W(400)})()`], ['', REG({ surname: 'Сәрсенов', name: 'Нұрлан', login: 'nurlan_s', pass: 'xxxxxxxx' }) + `;$$('select[name=group]')[0].selectedIndex=1`], ['s1', '1', '.auth .card'],
  ['s2', `as('nurlan')`, '#app', 460], ['s3', `(async()=>{$$('[data-t]')[0].click();await W(200)})()`, 'dialog'],
  ['s4', `(async()=>{$$('dialog [type=submit]')[0].click();await W(2000);const w=$$('#warn button')[0];if(w){w.click();await W(1800)}window.pick=n=>$$('.opt').filter(o=>OK.includes(o.innerText.split('\\n').pop().trim())).slice(0,n).forEach(o=>o.querySelector('input').click());pick(9);await W(200)})()`, '#app', 640],
  ['s5', `(async()=>{Object.defineProperty(document,'hidden',{get:()=>true,configurable:true});document.dispatchEvent(new Event('visibilitychange'));await W(300);Object.defineProperty(document,'hidden',{get:()=>false,configurable:true});await W(700)})()`, '#warn .card'],
  ['s6', `(async()=>{$$('#warn button')[0].click();await W(1800);for(const i of [1,2]){$$('#nav button')[i].click();await W(100);pick(9)}await W(100);$$('#fin')[0].click();await W(200);$$('dialog [type=submit]')[0].click();await W(500);const t=$$('#toast')[0];t.className='';await W(300)})()`, '.wrap'],
  ['t1', `(async()=>{API.set(null);App.render();$$('[data-m=register]')[0].click();const r=$$('[value=teacher]')[0];r.checked=true;r.dispatchEvent(new Event('change'));await W(200)})()`], ['', REG({ surname: 'Серікова', name: 'Айгүл', code: '••••••••', login: 'aigul', pass: 'xxxxxxxx' })], ['t1', '1', '.auth .card'],
  ['t2', `as('aigul')`, '#app', 300], ['t3', `(async()=>{document.head.insertAdjacentHTML('beforeend','<style>.savebar{position:static!important}</style>');$$('[data-a=edit]')[0].click();await W(500)})()`, '#view > .card'], ['t4', '1', '.q'], ['t5', '1', '.xl'],
  ['t6', `(async()=>{$$('[data-tab=stats]')[0].click();await W(400)})()`, '#view', 640], ['t7', `(async()=>{$$('[data-re]')[1].click();await W(200);$$('dialog [type=submit]')[0].click();await W(300);$$('#toast')[0].className='';await W(300)})()`, '.scroll'],
  ['t8', `(async()=>{$$('[data-tab=students]')[0].click();await W(400)})()`, '#view'],
  ['t9', `(async()=>{const u=(p,f)=>pic(p,f).toDataURL('image/jpeg',.9),orig=API.call,call=orig.bind(API);
    const ph=[[2,'start',u([MAN])],[214,'phone',u([MAN],1)],[506,'noface',u([])],[731,'many',u([[230,...MAN.slice(1)],[500,'#6b8f5a','#4a3226','#eec3a2',.8]])]].map(p=>({sec:p[0],kind:p[1],img:p[2]}));
    API.call=async(a,d)=>{if(a==='tPhotos')return{photos:ph};const r=await call(a,d);if(a==='tStats')r.attempts.filter(x=>x.fullname.startsWith('Омаров')).forEach(x=>x.cam={on:1,ev:ph.slice(1).map(p=>[p.sec,p.kind])});return r};
    $$('[data-tab=stats]')[0].click();await W(500);$$('[data-cam]')[0].click();await W(400);API.call=orig})()`, 'dialog'],
  ['s7', `(async()=>{$$('dialog button','Жабу')[0].click();await W(200);const t=(await API.call('tTest',{id:tid})).test;t.camera=1;t.attempts=3;await API.call('tSaveTest',{test:t});await as('nurlan');$$('[data-t]')[0].click();await W(300);$$('dialog [name=agree]')[0].checked=true})()`, 'dialog'],
  ['s8', `(async()=>{Camera.open=async()=>{const v=document.createElement('video');v.muted=true;v.style.transform='none';v.srcObject=pic([[320,...MAN.slice(1)]]).captureStream(5);return v};Camera.model=async()=>true;Camera.faces=()=>1;$$('dialog [type=submit]')[0].click();await W(1800)})()`, 'dialog']
];
(async () => {
  const what = process.argv[2] || 'img', dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shots-')); await new Promise(r => srv.listen(PORT, r));
  const edge = spawn('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', ['--headless=new', '--remote-debugging-port=' + DBG, '--user-data-dir=' + dir, '--no-first-run', '--window-size=1000,900', 'about:blank'], { stdio: 'ignore' });
  try {
    let t; for (let i = 0; i < 40 && !t; i++) { await W(250); try { t = (await (await fetch(`http://127.0.0.1:${DBG}/json`)).json()).find(x => x.type === 'page'); } catch (e) { } }
    const ws = new WebSocket(t.webSocketDebuggerUrl), wait = {}; let n = 0; await new Promise(r => ws.onopen = r);
    ws.onmessage = m => { m = JSON.parse(m.data); if (wait[m.id]) wait[m.id](m); };
    const cdp = (method, params) => new Promise((r, j) => { const id = ++n; wait[id] = m => m.error ? j(new Error(method + ': ' + m.error.message)) : r(m.result); ws.send(JSON.stringify({ id, method, params })); });
    const ev = async x => { const r = await cdp('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(x.slice(0, 90) + ' → ' + (r.exceptionDetails.exception.description || r.exceptionDetails.text)); return r.result.value; };
    const go = async u => { await cdp('Page.navigate', { url: `http://localhost:${PORT}/${u}` }); for (let i = 0; i < 60; i++) { await W(250); if (await ev(`location.port==='${PORT}'&&document.readyState==='complete'`)) break; } await ev('document.fonts.ready.then(()=>1)'); };
    await cdp('Emulation.setFocusEmulationEnabled', { enabled: true });
    if (what === 'pdf') for (const f of ['student', 'teacher']) {
      await go(`help/${f}.html`); await ev(`Promise.all([...document.images].map(i=>i.decode()))`);
      const r = await cdp('Page.printToPDF', { printBackground: true, preferCSSPageSize: true });
      fs.writeFileSync(path.join(ROOT, 'help', f === 'student' ? 'nusqaulyq-student.pdf' : 'nusqaulyq-oqytushy.pdf'), Buffer.from(r.data, 'base64'));
    } else {
      await cdp('Emulation.setDeviceMetricsOverride', { width: 1100, height: 4200, deviceScaleFactor: 1.5, mobile: false }); await go(''); await ev(SETUP); await ev(DRAW + '1');
      for (const [name, js, sel, max = 1300] of IMG) {
        await ev(js); if (!sel) continue;
        const b = await ev(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();document.activeElement.blur();return {x:Math.max(0,r.x+scrollX-6),y:Math.max(0,r.y+scrollY-6),width:Math.min(1100,r.width+12),height:Math.min(${max},r.height+12)}})()`);
        const r = await cdp('Page.captureScreenshot', { format: 'jpeg', quality: 82, clip: { ...b, scale: 1 } });
        fs.writeFileSync(path.join(ROOT, 'help/img', name + '.jpg'), Buffer.from(r.data, 'base64')); console.log(name, Math.round(b.width) + 'x' + Math.round(b.height));
      }
    }
    await cdp('Browser.close').catch(() => { });
  } finally { await W(300); edge.kill(); srv.close(); await W(500); try { fs.rmSync(dir, { recursive: true, force: true }); } catch (e) { } }
  process.exit(0);
})().catch(e => { console.error(e.message); process.exit(1); });
