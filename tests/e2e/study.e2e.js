// UI tests for the plan, topic tracker, mock exams, mistake notebook, quests and badges.
const { chromium } = require('playwright');
const startServer = require('./server');
let pass = 0, fail = 0; const ok = (n, c, x = '') => { (c ? pass++ : fail++); console.log((c ? 'PASS ' : 'FAIL ') + n + (c ? '' : '  -> ' + x)); };
(async () => {
  const srv = await startServer();
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const page = await ctx.newPage(); const errs = [];
  page.on('pageerror', e => errs.push('PAGEERR ' + e.message)); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('dialog', d => d.accept());
  await page.goto(srv.url); await page.evaluate(() => localStorage.clear()); await page.reload();
  await page.selectOption('#onExam', 'KPSS'); await page.fill('#onDate', '2027-06-20'); await page.click('[data-action=onboard-done]');
  const st = () => page.evaluate(() => SarmalixApp.getState());
  const seen = [];

  // ---- Quests
  ok('3 quests on the focus tab', (await page.$$('#questList .quest')).length === 3);
  ok('first quest is the focus quest', /odaklan/.test(await page.textContent('#questList .quest')));

  // ---- Plan + topic tracker
  await page.click('#nav-plan');
  ok('plan tab opens with the exam header', /KPSS/.test(await page.textContent('#planHeader')) && /0\/\d+ konu/.test(await page.textContent('#planHeader')));
  ok('7 plan days, first is today', (await page.$$('#planDays .plan-day')).length === 7 && /Bugün/.test(await page.textContent('#planDays .plan-day h4')));
  const firstKey = await page.getAttribute('#planDays .topic-row .st-btn', 'data-key');
  await page.click('#planDays .topic-row .st-btn');
  let s = await st();
  ok('plan topic cycles to "studying"', s.topics[firstKey] && s.topics[firstKey].s === 1, JSON.stringify(s.topics));
  await page.click('#planDays .topic-row .st-btn');
  s = await st();
  ok('second tap marks it done and counts it', s.topics[firstKey].s === 2 && s.totals.topics === 1 && s.daily.topic === 1);
  ok('done topics leave the plan', !(await page.$$eval('#planDays .topic-row', els => els.some(e => e.dataset.key === 'x'))) && (await page.$$eval('#planDays .topic-row', els => els.every(e => !e.classList.contains('s2')))));
  await page.click('details.subj > summary');
  ok('subject opens and stays open after a re-render', await page.evaluate(() => document.querySelector('details.subj').open));
  await page.click('details.subj .topic-row .st-btn'); await page.click('details.subj .topic-row .st-btn'); await page.click('details.subj .topic-row .st-btn');
  s = await st();
  ok('third tap resets the topic', Object.keys(s.topics).length === 1);
  ok('subject stays open after re-render', await page.evaluate(() => document.querySelector('details.subj').open));
  ok('progress bar reflects the done topic', /1\/\d+ konu/.test(await page.textContent('#planHeader')));

  // ---- Heatmap and badges
  ok('heatmap has 12 columns of 7 days', (await page.$$('#heatmap .col')).length === 12 && (await page.$$('#heatmap .col:first-child i')).length === 7);
  ok('badge grid lists every badge', (await page.$$("#badgeGrid .badge-item")).length === 19);

  // ---- Mistake notebook
  await page.click('#nav-optic'); await page.click('[data-action=exam-sub][data-sub=mistakes]');
  ok('mistake subjects follow the exam', (await page.$$eval('#mSubject option', o => o.map(x => x.value))).includes('Tarih'));
  await page.selectOption('#mSubject', 'Matematik');
  ok('topic list follows the subject', (await page.$$eval('#mTopic option', o => o.map(x => x.value))).includes('Problemler') || (await page.$$eval('#mTopic option', o => o.length)) > 3);
  await page.click('[data-action=mistake-add]');
  ok('empty mistake is rejected', (await st()).mistakes.length === 0);
  await page.selectOption('#mTopic', { index: 1 });
  await page.fill('#mText', '<img src=x onerror=alert(1)> 2+2*3 işleminde 12 buldum'); await page.fill('#mAnswer', '8');
  await page.click('[data-action=mistake-add]');
  s = await st();
  ok('mistake saved with subject and topic', s.mistakes.length === 1 && s.mistakes[0].subject === 'Matematik' && !!s.mistakes[0].topic);
  ok('mistake text is escaped', (await page.$$('#mistakeList img')).length === 0 && /2\+2\*3/.test(await page.textContent('#mistakeList')));
  ok('mistake stats bar shown', (await page.$$('#mistakeStats .hbar')).length === 1);
  const cardsBefore = s.cards.length;
  await page.click('[data-action=mistake-card]');
  s = await st();
  ok('mistake becomes an SM-2 card', s.cards.length === cardsBefore + 1 && s.cards[0].tag === 'yanlış' && s.mistakes[0].carded);
  await page.click('[data-action=mistake-from-optic]');
  ok('optic import needs an answer key', /anahtar/.test(await page.textContent('#toasts')));
  await page.evaluate(() => { const a = SarmalixApp.getState(); a.optic = { 1: 'A', 2: 'B', 3: 'C' }; a.opticKey = { 1: 'A', 2: 'C', 3: 'C' }; });
  await page.click('[data-action=mistake-from-optic]');
  s = await st();
  ok('optic wrong answers are added once', s.mistakes.length === 2 && /2\. soru/.test(s.mistakes[1].text));
  await page.click('[data-action=mistake-from-optic]');
  ok('no duplicate on a second import', (await st()).mistakes.length === 2);
  await page.click('[data-action=mistake-del]');
  ok('mistake delete works', (await st()).mistakes.length === 1);

  // ---- Mock exams
  await page.click('[data-action=exam-sub][data-sub=mock]');
  ok('mock form has KPSS parts', (await page.$$('#mockParts .mock-part')).length === 7);
  await page.click('[data-action=mock-save]');
  ok('empty mock is rejected', (await st()).mocks.length === 0);
  await page.fill('#mockName', 'Deneme 1'); await page.fill('#mockD0', '24'); await page.fill('#mockY0', '4'); await page.fill('#mockD1', '20'); await page.fill('#mockY1', '8');
  ok('net preview is live', /Toplam net: 41/.test(await page.textContent('#mockNetPreview')), await page.textContent('#mockNetPreview'));
  await page.selectOption('#mockPenalty', '0');
  ok('penalty 0 changes the preview', /Toplam net: 44/.test(await page.textContent('#mockNetPreview')));
  await page.selectOption('#mockPenalty', '4');
  const xp0 = (await st()).xp;
  await page.click('[data-action=mock-save]');
  s = await st();
  ok('mock saved with net 41', s.mocks.length === 1 && s.mocks[0].net === 41 && s.xp >= xp0 + 20, JSON.stringify(s.mocks));
  ok('summary shows the last net', /41/.test(await page.textContent('#mockSummary')));
  await page.fill('#mockD0', '30'); await page.fill('#mockY0', '0'); await page.click('[data-action=mock-save]');
  ok('chart appears with two mocks', (await page.$$('#mockChart svg polyline')).length === 1);
  await page.click('#mockList [data-action=mock-del]');
  ok('mock delete works', (await st()).mocks.length === 1);
  await page.selectOption('#examMinutes', '30'); 
  ok('exam timer shows the chosen length', (await page.textContent('#examTimerDisplay')) === '30:00');
  await page.click('#examTimerBtn'); await page.waitForTimeout(1200);
  ok('exam timer counts down', (await page.textContent('#examTimerDisplay')) !== '30:00' && (await page.textContent('#examTimerBtn')) === 'Durdur');
  await page.click('#examTimerBtn');
  ok('exam timer stops', (await page.textContent('#examTimerBtn')) === 'Başlat');


  // ---- AI topic center: lesson, test, cards, ask
  await page.route('https://fake-worker.example/**', async (route) => {
    const body = JSON.parse(route.request().postData() || '{}');
    const hdr = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (route.request().method() === 'OPTIONS') return route.fulfill({ status: 204, headers: hdr });
    seen.push(body.mode);
    const qs = [0, 1, 2, 3, 4].map((i) => ({ q: 'Soru ' + (i + 1) + '?', options: ['a', 'b', 'c', 'd', 'e'].map((x) => x + i), answer: i % 5, explain: 'Açıklama ' + (i + 1) }));
    const out = body.mode === 'drill' ? { reply: '[]', questions: qs, quota: { limit: 10, remaining: 8 } }
      : body.mode === 'flashcards' ? { reply: '[]', cards: [{ front: 'Tanım?', back: 'Cevap' }, { front: 'Kural?', back: 'Madde' }] }
      : { reply: '**Kısa Tanım**\nBu bir konu anlatımıdır. <img src=x onerror=alert(1)>', quota: { limit: 10, remaining: 9 } };
    await route.fulfill({ status: 200, headers: { ...hdr, 'content-type': 'application/json' }, body: JSON.stringify(out) });
  });
  await page.evaluate(() => { const a = SarmalixApp.getState(); a.workerUrl = 'https://fake-worker.example'; a.aiConsent = true; });
  await page.click('#nav-plan');
  await page.click('details.subj .topic-row .name-btn');
  ok('topic center opens', await page.evaluate(() => document.getElementById('topicDlg').open) && (await page.textContent('#tdTitle')).length > 2);
  ok('lesson is offered before generation', (await page.$$('[data-action=td-lesson-gen]')).length === 1);
  await page.click('[data-action=td-lesson-gen]'); await page.waitForSelector('#tdBody .ai-output');
  s = await st();
  ok('lesson saved and rendered safely', Object.keys(s.lessons).length === 1 && /Kısa Tanım/.test(await page.textContent('#tdBody')) && (await page.$$('#tdBody img')).length === 0);
  const cardsBefore2 = s.cards.length;
  await page.click('[data-action=td-cards]'); await page.waitForFunction(() => SarmalixApp.getState().cards.length > 0 && document.querySelector('#tdBody .ai-output'));
  ok('lesson turned into cards', (await st()).cards.length === cardsBefore2 + 2);
  await page.click('[data-action=td-view][data-v=drill]');
  await page.click('[data-action=td-drill-gen]'); await page.waitForSelector('.drill-opt');
  s = await st();
  ok('test generated and stored', Object.keys(s.drills).length === 1 && s.drills[Object.keys(s.drills)[0]].qs.length === 5);
  const mistakes0 = s.mistakes.length, xp1 = s.xp;
  // answers: question i has correct index i; pick correct for 0,1,2 and wrong for 3,4
  for (let i = 0; i < 5; i++) {
    await page.click('.drill-opt:nth-of-type(' + ((i < 3 ? i : (i + 1) % 5) + 1) + ')');
    ok('feedback shown for question ' + (i + 1), (await page.$$('.drill-opt.right')).length === 1 && /Açıklama/.test(await page.textContent('.drill-explain')));
    await page.click('[data-action=drill-next]');
  }
  s = await st();
  ok('score card shows 3/5', /3\/5/.test(await page.textContent('.drill-score')));
  ok('first completion pays XP and counts the quest', s.xp >= xp1 + 22 && s.daily.drill === 1 && s.totals.drills === 1);
  ok('wrong answers go to the mistake notebook', s.mistakes.length === mistakes0 + 2 && /Doğru:/.test(s.mistakes.at(-1).answer));
  await page.click('[data-action=td-drill-start]');
  for (let i = 0; i < 5; i++) { await page.click('.drill-opt:nth-of-type(' + (i + 1) + ')'); await page.click('[data-action=drill-next]'); }
  s = await st();
  ok('retake gives no extra XP or quest progress', s.daily.drill === 1 && s.totals.drills === 1 && s.totals.perfect === undefined && s.drills[Object.keys(s.drills)[0]].best === 5);
  await page.click('[data-action=td-ask]');
  ok('"ask AI" closes the dialog and prefills the coach', !(await page.evaluate(() => document.getElementById('topicDlg').open)) && /Sorum:/.test(await page.inputValue('#aiPrompt')));
  ok('worker saw lesson, flashcards and drill modes', ['lesson', 'flashcards', 'drill'].every((m) => seen.includes(m)), seen.join());
  await page.click('#nav-plan'); await page.click('details.subj .topic-row .name-btn');
  ok('cached lesson opens without a request', /Kısa Tanım/.test(await page.textContent('#tdBody')));
  await page.click('[data-action=topic-close]');

  // ---- Weak topics feed the plan, quests pay out, badges are awarded
  await page.evaluate(() => { const a = SarmalixApp.getState(); a.minsToday = 25; });
  await page.click('#nav-focus');
  await page.evaluate(() => document.querySelector('[data-action=timer-set][data-min="15"]').click());
  const qs = await page.evaluate(() => SarmalixCore.questStatus(SarmalixApp.getState(), SarmalixCore.todayKey()));
  ok('focus quest completes at 25 min', qs[0].done);
  await page.click('#nav-plan');
  await page.click('#nav-focus');
  ok('quest rows render progress', (await page.$$('#questList .bar i')).length === 3);
  s = await st();
  ok('mock badge awarded', !!s.badges.mock_1);

  // ---- Persistence + backup round trip
  await page.reload(); await page.waitForTimeout(300);
  s = await st();
  ok('study data survives a reload', s.mocks.length === 1 && s.mistakes.length === 3 && Object.keys(s.topics).length === 1 && Object.keys(s.lessons).length === 1 && Object.keys(s.drills).length === 1);
  await page.click('#nav-settings');
  const dl = page.waitForEvent('download'); await page.click('[data-action=backup-export]'); const file = await dl;
  const fs = require('fs'), json = JSON.parse(fs.readFileSync(await file.path(), 'utf8'));
  ok('backup contains the study data', json.mocks.length === 1 && json.mistakes.length === 3 && json.topics && json.badges && json.lessons && json.drills);

  // ---- Layout
  await page.setViewportSize({ width: 320, height: 640 });
  for (const t of ['focus', 'plan', 'lang', 'optic', 'cards', 'ai', 'settings']) {
    await page.click('#nav-' + t);
    const ov = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
    ok('no horizontal overflow on ' + t + ' at 320px', !ov);
  }
  await page.click('#nav-optic');
  for (const sub of ['mock', 'mistakes']) {
    await page.click('[data-action=exam-sub][data-sub=' + sub + ']');
    ok('no horizontal overflow on exam/' + sub, !(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)));
  }
  ok('no console/page errors', errs.length === 0, JSON.stringify(errs));
  console.log(`\n${pass} passed, ${fail} failed`);
  await b.close(); srv.close(); if (fail) process.exit(1);
})().catch(e => { console.error('E2E CRASHED', e); process.exit(1); });
