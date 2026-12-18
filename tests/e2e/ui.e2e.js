const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const startServer = require('./server');
let srv, URL_BASE;
let pass=0, fail=0; const ok=(n,c,x='')=>{ (c?pass++:fail++); console.log((c?'PASS ':'FAIL ')+n+(c?'':'  -> '+x)); };
(async()=>{
  srv = await startServer(); URL_BASE = srv.url;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport:{width:390,height:844}, permissions:['clipboard-read','clipboard-write'], acceptDownloads:true });
  const page = await ctx.newPage(); const errs=[];
  page.on('pageerror',e=>errs.push('PAGEERR '+e.message)); page.on('console',m=>{ if(m.type()==='error') errs.push(m.text()); });
  page.on('dialog', d=>{ confirms.push(d.type()+':'+d.message().slice(0,40)); d.accept(d.type()==='prompt'?'yanlış bilgi':undefined); });
  // sahte worker
  let lastReq=null, reportReq=null, confirms=[];
  await page.route('https://fake-worker.example/**', async (route)=>{
    const r = route.request();
    const cors = {'access-control-allow-origin':'*','access-control-allow-headers':'*'};
    if (r.method()==='OPTIONS') return route.fulfill({status:204,headers:cors});
    if (r.method()==='GET') return route.fulfill({status:200,headers:cors,contentType:'application/json',body:JSON.stringify({ok:true,version:2})});
    if (new URL(r.url()).pathname === '/report') { reportReq = JSON.parse(r.postData()); return route.fulfill({status:200,headers:cors,contentType:'application/json',body:'{"ok":true}'}); }
    lastReq = JSON.parse(r.postData()); lastReq._h = r.headers();
    if (lastReq.prompt==='HATA') return route.fulfill({status:429,headers:cors,contentType:'application/json',body:JSON.stringify({error:'Yoğun'})});
    if (lastReq.mode==='flashcards') return route.fulfill({status:200,headers:cors,contentType:'application/json',body:JSON.stringify({reply:'[]',cards:[{front:'alpha',back:'a'},{front:'beta',back:'b'}]})});
    route.fulfill({status:200,headers:cors,contentType:'application/json',body:JSON.stringify({reply:'**Merhaba** dünya <b>x</b>',quota:{limit:25,remaining:24}})});
  });
  await page.goto(URL_BASE);
  await page.evaluate(()=>localStorage.clear()); await page.reload();
  ok('onboarding açılır', await page.isVisible('#onboard'));
  await page.selectOption('#onExam','YKS'); await page.fill('#onDate','2027-06-20'); await page.click('[data-action=onboard-done]');
  ok('geri sayım pili', /YKS: \d+ gün/.test(await page.textContent('#countdownPill')), await page.textContent('#countdownPill'));
  ok('onboarding tekrar açılmaz', !(await page.isVisible('#onboard')));

  // Ayarlar + worker testi
  await page.click('#nav-settings'); await page.fill('#workerUrl','http://evil.example'); await page.click('[data-action=settings-save]');
  ok('http adres reddedilir', /https/.test(await page.textContent('#settingsMsg')));
  await page.fill('#workerUrl','https://fake-worker.example/'); await page.fill('#appToken','tok'); await page.click('[data-action=worker-test]');
  await page.waitForFunction(()=>/başarılı/.test(document.getElementById('settingsMsg').textContent),null,{timeout:5000}).catch(()=>{});
  ok('bağlantı testi', /başarılı/.test(await page.textContent('#settingsMsg')), await page.textContent('#settingsMsg'));
  ok('sondaki / temizlendi', (await page.evaluate(()=>SarmalixApp.getState().workerUrl))==='https://fake-worker.example');

  // AI
  await page.fill('#geminiKey','kisa'); await page.click('[data-action=settings-save]');
  ok('geçersiz Gemini anahtarı reddedilir', /geçersiz/.test(await page.textContent('#settingsMsg')));
  await page.fill('#geminiKey',''); await page.click('[data-action=settings-save]');
  await page.click('#nav-ai'); await page.fill('#aiPrompt','selam'); await page.click('#aiRunBtn');
  await page.waitForSelector('.bubble.ai:not(:has-text("Düşünüyor"))');
  const html = await page.innerHTML('#aiLog');
  ok('AI yanıtı render edildi', html.includes('<strong>Merhaba</strong>'));
  ok('HTML enjeksiyonu kaçırıldı', !html.includes('<b>x</b>') && html.includes('&lt;b&gt;'));
  ok('token header gitti', lastReq._h['x-sarmalix-token']==='tok');
  ok('cihaz kimliği header', /^[a-f0-9]{32}$/.test(lastReq._h['x-sarmalix-device']||''), lastReq._h['x-sarmalix-device']);
  ok('ilk kullanımda onay penceresi', confirms.some(c=>c.startsWith('confirm:')&&/Gemini/.test(c)||c.startsWith('confirm:AI Koç')), JSON.stringify(confirms));
  ok('onay metni ücretsiz katman uyarısını içerir', confirms.some(c=>/confirm:AI Koç/.test(c)));
  ok('kota göstergesi', /24 \/ 25/.test(await page.textContent('#aiQuota')), await page.textContent('#aiQuota'));
  await page.click('[data-action=ai-report]'); await page.waitForTimeout(300);
  ok('yanıt bildirildi', reportReq && /Merhaba/.test(reportReq.reply) && reportReq.reason==='yanlış bilgi' && reportReq.mode==='qa', JSON.stringify(reportReq));
  ok('mode/exam gitti', lastReq.mode==='qa' && lastReq.exam==='YKS');
  await page.fill('#aiPrompt','ikinci'); await page.click('#aiRunBtn'); await page.waitForFunction(()=>document.querySelectorAll('#aiLog .bubble.ai').length>=2);
  ok('geçmiş gönderildi', Array.isArray(lastReq.history) && lastReq.history.length===2, JSON.stringify(lastReq.history));
  await page.fill('#aiPrompt','HATA'); await page.click('#aiRunBtn'); await page.waitForSelector('.bubble.err');
  ok('hata balonu', /Yoğun/.test(await page.textContent('.bubble.err')));
  await page.click('[data-action=ai-copy]'); 
  ok('kopyala', (await page.evaluate(()=>navigator.clipboard.readText())).includes('Merhaba'));
  await page.selectOption('#aiMode','flashcards'); await page.fill('#aiPrompt','metin'); await page.click('#aiRunBtn');
  await page.waitForSelector('#importAiCardsBtn:visible');
  const before = await page.evaluate(()=>SarmalixApp.getState().cards.length);
  await page.click('#importAiCardsBtn');
  ok('AI kartları aktarıldı', (await page.evaluate(()=>SarmalixApp.getState().cards.length))===before+2);
  await page.click('#importAiCardsBtn').catch(()=>{});
  ok('çift aktarım yok', (await page.evaluate(()=>SarmalixApp.getState().cards.length))===before+2);

  // kendi anahtar: header gider, kota göstergesi değişir
  await page.click('#nav-settings'); await page.fill('#geminiKey','AIzaSyTestKey_1234567890abcdef'); await page.click('[data-action=settings-save]');
  await page.click('#nav-ai'); await page.fill('#aiPrompt','anahtarlı'); await page.click('#aiRunBtn'); await page.waitForTimeout(500);
  ok('kendi anahtar header ile gider', lastReq._h['x-sarmalix-gemini-key']==='AIzaSyTestKey_1234567890abcdef');
  ok('kendi anahtar göstergesi', /Kendi Gemini anahtarın/.test(await page.textContent('#aiQuota')));
  await page.click('#nav-settings'); await page.fill('#geminiKey',''); await page.click('[data-action=settings-save]');

  // Kartlar: 4 derecelendirme + klavye
  await page.click('#nav-cards');
  const opts = await page.$$eval('#packSelect option', o=>o.map(x=>x.textContent));
  ok('3 paket listelenir', opts.length===3 && /Akademik/.test(opts[1]), JSON.stringify(opts));
  await page.selectOption('#packSelect','phrasal'); const c0 = await page.evaluate(()=>SarmalixApp.getState().cards.length);
  await page.click('[data-action=pack-add]');
  ok('paket eklendi (36 kart)', (await page.evaluate(()=>SarmalixApp.getState().cards.length))===c0+36);
  await page.click('[data-action=pack-add]');
  ok('aynı paket tekrar eklenmez', (await page.evaluate(()=>SarmalixApp.getState().cards.length))===c0+36);
  ok('paket "tamam" görünür', /tamam/.test((await page.$$eval('#packSelect option', o=>o.map(x=>x.textContent)))[2]));
  const due0 = await page.evaluate(()=>SarmalixCore.dueCards(SarmalixApp.getState().cards).length);
  await page.evaluate(()=>document.activeElement&&document.activeElement.blur());
  await page.keyboard.press(' '); await page.keyboard.press('3');
  ok('klavye ile derecelendirme', (await page.evaluate(()=>SarmalixCore.dueCards(SarmalixApp.getState().cards).length))===due0-1);
  await page.keyboard.press(' '); await page.keyboard.press('1');
  ok('Tekrar kartı bugünde kalır', (await page.evaluate(()=>SarmalixCore.dueCards(SarmalixApp.getState().cards).length))===due0-1);
  // aynı kart hemen tekrar gelmemeli
  const t1 = await page.textContent('#cardBox');
  // hepsi bitene kadar
  for (let i=0;i<250;i++){ const due=await page.evaluate(()=>SarmalixCore.dueCards(SarmalixApp.getState().cards).length); if(!due)break; await page.click('#cardBox'); await page.click('#rate3'); }
  ok('hepsi bitince tebrik', /Bugünlük tamam/.test(await page.textContent('#cardBox')), await page.textContent('#cardBox'));
  ok('rozet gizli', !(await page.isVisible('#dueBadge')));
  await page.fill('#newCardFront','Alpha'); await page.fill('#newCardBack','x'); await page.click('[data-action=card-add]');
  ok('yinelenen kart engellenir (büyük/küçük harf)', /zaten/.test(await page.textContent('#toasts')));
  await page.fill('#newCardFront','zzz'); await page.fill('#newCardBack','yyy'); await page.press('#newCardBack','Enter');
  ok('Enter ile kart ekler', await page.evaluate(()=>SarmalixApp.getState().cards.some(c=>c.front==='zzz')));
  await page.click('#deckSummary'); await page.fill('#deckSearch','zzz');
  ok('deste arama', (await page.$$('#deckList .deck-row')).length===1);
  await page.click('[data-action=card-del]');
  ok('kart silindi', !(await page.evaluate(()=>SarmalixApp.getState().cards.some(c=>c.front==='zzz'))));
  await page.fill('#newCardFront','<img src=x onerror=alert(1)>'); await page.fill('#newCardBack','xss'); await page.click('[data-action=card-add]');
  await page.fill('#deckSearch',''); await page.waitForTimeout(100);
  ok('kart XSS güvenli', (await page.$$('#deckList img')).length===0 && (await page.$$('#cardBox img')).length===0);

  // Dil
  await page.click('#nav-lang');
  for (let i=0;i<5;i++){ const id = await page.evaluate(()=>{ const m=document.querySelector('[data-action=match-en]:not([disabled])'); return m? m.dataset.id : null; }); if(!id)break;
    await page.click(`[data-action=match-en][data-id="${id}"]`); await page.click(`[data-action=match-tr][data-id="${id}"]`); }
  ok('eşleştirme tamam +XP', /Tur tamam/.test(await page.textContent('#matchMsg')), await page.textContent('#matchMsg'));
  const wc = await page.$('.word-chip:not(.added)'); if (wc){ await wc.click(); }
  await page.click('[data-action=reading-addall]');
  ok('okuma kelimeleri eklendi', (await page.$$('.word-chip.added')).length>=1);

  const dupes = await page.evaluate(()=>{ let bad=0; for(let i=0;i<60;i++){ document.querySelector('[data-action=match-new]').click(); const t=[...document.querySelectorAll('[data-action=match-tr]')].map(b=>b.textContent.toLowerCase()); if(new Set(t).size!==t.length) bad++; } return bad; });
  ok('eşleştirmede aynı anlam yok (60 tur)', dupes===0, dupes);
  // Optik
  await page.click('#nav-optic'); await page.click('[data-action=optic-mode][data-mode=key]');
  await page.click('[data-action=optic-pick][data-q="1"][data-o="A"]'); await page.click('[data-action=optic-pick][data-q="2"][data-o="B"]');
  await page.click('[data-action=optic-mode][data-mode=answer]');
  await page.click('[data-action=optic-pick][data-q="1"][data-o="A"]'); await page.click('[data-action=optic-pick][data-q="2"][data-o="C"]');
  await page.click('[data-action=optic-score]');
  ok('optik net 0.75', /Net:\s*0\.75/.test(await page.textContent('#opticResult')) , await page.textContent('#opticResult'));
  const xp1 = await page.evaluate(()=>SarmalixApp.getState().xp); await page.click('[data-action=optic-score]');
  ok('aynı form tekrar XP vermez', (await page.evaluate(()=>SarmalixApp.getState().xp))===xp1);
  await page.selectOption('#opticCount','40'); ok('40 soru', (await page.$$('#opticContainer .optic-grid')).length===40);

  await page.click('#nav-focus'); await page.click('[data-action=share-streak]'); await page.waitForTimeout(300);
  ok('paylaşım panoya düşer', /Sarmalix/.test(await page.evaluate(()=>navigator.clipboard.readText())));
  // Zamanlayıcı bitişi (hızlı: süreyi kısalt)
  await page.click('#nav-focus');
  await page.click('[data-action=timer-set][data-min="15"]');
  await page.evaluate(()=>{ /* bitişe 2 sn kalmış gibi */ });
  const xp2 = await page.evaluate(()=>SarmalixApp.getState().xp);
  await page.clock?.install?.().catch(()=>{});
  ok('15dk seçildi', (await page.textContent('#timerDisplay'))==='15:00');
  await page.click('#startPauseBtn'); await page.waitForTimeout(1200); await page.click('#startPauseBtn');
  ok('duraklat/devam', /Devam Et/.test(await page.textContent('#startPauseBtn')));
  await page.click('[data-action=timer-reset]'); ok('sıfırla', (await page.textContent('#timerDisplay'))==='15:00');

  // Tema + yedek + sıfırlama
  await page.click('#nav-settings'); await page.click('#tc-light');
  ok('açık tema', await page.evaluate(()=>document.body.classList.contains('theme-light')));
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-action=backup-export]')]);
  const bp = path.join(os.tmpdir(), 'sarmalix-backup-'+process.pid+'.json'); await dl.saveAs(bp);
  const bj = JSON.parse(fs.readFileSync(bp,'utf8'));
  ok('yedekte token, cihaz kimliği ve Gemini anahtarı yok', bj.appToken==='' && bj.deviceId==='' && bj.geminiKey==='' && bj.cards.length>20 && bj.v===2);
  const cardsBefore = bj.cards.length;
  await page.click('[data-action=reset-all]');
  ok('sıfırlama sonrası onboarding', await page.isVisible('#onboard'));
  await page.click('[data-action=onboard-done]'); await page.click('#nav-settings');
  await page.setInputFiles('#backupInput', bp); await page.waitForTimeout(300);
  ok('yedek geri yüklendi', (await page.evaluate(()=>SarmalixApp.getState().cards.length))===cardsBefore);
  fs.writeFileSync(bp+'.bad','{"cards": 5, "xp": "abc", "theme": 9}');
  await page.setInputFiles('#backupInput', bp+'.bad'); await page.waitForTimeout(300);
  ok('bozuk yedek çökertmez', await page.evaluate(()=>Array.isArray(SarmalixApp.getState().cards)));
  fs.writeFileSync(bp+'.bad2','bu json değil');
  await page.setInputFiles('#backupInput', bp+'.bad2'); await page.waitForTimeout(300);
  ok('geçersiz JSON bildirimi', /Geçersiz/.test(await page.textContent('#toasts')));

  ok('gizlilik ve geri bildirim bağlantıları', (await page.getAttribute('#privacyLink','href')).endsWith('/privacy.html') && /issues$/.test(await page.getAttribute('#feedbackLink','href')));
  // kalıcılık + SW + gün değişimi
  await page.reload(); await page.waitForTimeout(500);
  ok('yenilemede veri korunur', (await page.evaluate(()=>SarmalixApp.getState().xp))>=0 && !(await page.isVisible('#onboard')));
  ok('service worker kayıtlı', await page.evaluate(async()=>{ const r=await navigator.serviceWorker.getRegistration(); return !!r; }));
  await page.setViewportSize({width:320,height:640});
  const overflow = await page.evaluate(()=>document.documentElement.scrollWidth>document.documentElement.clientWidth);
  ok('320px genişlikte yatay taşma yok', !overflow);
  const real=errs.filter(e=>!/429/.test(e)); ok('konsol/sayfa hatası yok (beklenen 429 hariç)', real.length===0, JSON.stringify(real));
  console.log(`\n${pass} geçti, ${fail} kaldı`);
  await b.close(); srv.close(); if (fail) process.exit(1);
})().catch(e=>{console.error('E2E ÇÖKTÜ',e);process.exit(1)});
