const { chromium } = require('playwright');
const fs = require('fs'), os = require('os'), path = require('path');
const startServer = require('./server');
let srv, URL_BASE;
let pass=0,fail=0; const ok=(n,c,x='')=>{(c?pass++:fail++);console.log((c?'PASS ':'FAIL ')+n+(c?'':' -> '+x));};
(async()=>{
  srv = await startServer(); URL_BASE = srv.url;
  const b = await chromium.launch(); const ctx = await b.newContext(); const page = await ctx.newPage(); page.on('dialog',d=>d.accept());
  const errs=[]; page.on('pageerror',e=>errs.push(e.message));
  await page.clock.install({ time: new Date('2026-12-18T10:00:00') });
  await page.goto(URL_BASE); await page.click('[data-action=onboard-done]');
  await page.click('[data-action=timer-set][data-min="15"]'); await page.click('#startPauseBtn');
  await page.clock.fastForward(5*60*1000+2000); await page.waitForTimeout(100);
  let st = await page.evaluate(()=>SarmalixApp.getState());
  ok('5 dk geçti → 5 dk kredi', st.minsToday===5, st.minsToday);
  ok('ders toplamı', st.subjectMins['TYT']===5);
  ok('seri 1', st.streak===1);
  await page.clock.fastForward(10*60*1000+2000); await page.waitForTimeout(100);
  st = await page.evaluate(()=>SarmalixApp.getState());
  ok('bitişte 15 dk + 30 XP bonus', st.minsToday===15 && st.xp>=15*2+30, JSON.stringify([st.minsToday,st.xp]));
  ok('bitişte sayaç sıfırlandı, buton Başlat', (await page.textContent('#startPauseBtn'))==='Başlat' && (await page.textContent('#timerDisplay'))==='15:00');
  ok('günlük hedef çubuğu güncel', /15 \/ 60/.test(await page.textContent('#goalText')));
  // ertesi gün
  await page.clock.setSystemTime(new Date('2026-12-19T09:00:00')); await page.reload(); await page.waitForTimeout(300);
  st = await page.evaluate(()=>SarmalixApp.getState());
  ok('ertesi gün sayaç sıfırlandı, seri korundu', st.minsToday===0 && st.streak===1, JSON.stringify([st.minsToday,st.streak]));
  await page.click('#nav-cards'); await page.click('#cardBox'); await page.click('#rate3');
  st = await page.evaluate(()=>SarmalixApp.getState());
  ok('ertesi gün aktivite → seri 2', st.streak===2, st.streak);
  // 3 gün sonra seri kopar
  await page.clock.setSystemTime(new Date('2026-12-23T09:00:00')); await page.reload(); await page.waitForTimeout(300);
  ok('seri kopunca 0 gösterilir', (await page.textContent('#statStreak'))==='0');
  await page.click('#nav-cards'); await page.click('#cardBox'); await page.click('#rate3');
  ok('yeni aktivite → seri 1', (await page.evaluate(()=>SarmalixApp.getState().streak))===1);
  ok('hata yok', errs.length===0, errs.join('|'));
  console.log(`${pass} geçti, ${fail} kaldı`); await b.close(); srv.close(); if (fail) process.exit(1);
})().catch(e=>{console.error('ÇÖKTÜ',e.message);process.exit(1)});
