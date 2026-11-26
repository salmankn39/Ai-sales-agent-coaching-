// End-to-end tests for SETTER OS. Run: node setter-os/build.js && node setter-os/tests/run-tests.js
// Uses a mock of the claude.ai runtime (tests/mock-claude.js), so no real storage is touched.
// Sample data created here exists only inside these throwaway test browsers.
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, '..', 'dist');
const MOCK = fs.readFileSync(path.join(__dirname, 'mock-claude.js'), 'utf8');
let failures = 0, passes = 0;
const errors = [];
function ok(cond, msg) { if (cond) { passes++; console.log('  ✓ ' + msg); } else { failures++; console.log('  ✗ ' + msg); } }
function eq(a, b, msg) { ok(a === b, msg + ' (got ' + JSON.stringify(a) + ', want ' + JSON.stringify(b) + ')'); }

const server = http.createServer((req, res) => {
  fs.readFile(path.join(DIST, 'setter-os-standalone.html'), (e, b) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(b); });
});

async function newPage(browser, { time, store, viewport, context } = {}) {
  const ctx = context || await browser.newContext({ viewport: viewport || { width: 390, height: 844 }, deviceScaleFactor: 1 });
  if (!context) {
    await ctx.route(/fonts\.(googleapis|gstatic)\.com/, r => r.abort());
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: 'http://127.0.0.1:' + server.address().port });
    if (store) await ctx.addInitScript(s => { if (!sessionStorage.getItem('__seeded')) { localStorage.setItem('__mockdb__', s); sessionStorage.setItem('__seeded', '1'); } }, JSON.stringify(store));
    await ctx.addInitScript(MOCK);
  }
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g|ERR_FAILED|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text()); });
  if (time) await page.clock.install({ time: new Date(time) });
  await page.goto('http://127.0.0.1:' + server.address().port + '/');
  await ready(page);
  return { page, ctx };
}
const ready = page => page.waitForFunction(() => { const v = document.querySelector('.ctr-val'); return document.querySelector('#view .sec, #view .group, #view .tiles, #view .chips') && (!v || v.textContent.trim() !== '…'); }, null, { timeout: 15000 });
const saved = page => page.waitForFunction(() => /^Saved/.test((document.querySelector('.top .sync span') || {}).textContent || ''), null, { timeout: 15000 });
const val = (page, k) => page.locator('#view [data-key="ctr-' + k + '"] .ctr-val').first().innerText().then(t => Number(t.replace(/,/g, '')));
const tap = (page, k, n) => page.locator('#view [data-key="ctr-' + k + '"] [data-act="inc"][data-n="' + (n || 1) + '"]').first().click();
const store = page => page.evaluate(() => JSON.parse(localStorage.getItem('__mockdb__') || '{}'));
const base = 'data/users/u_test_owner/app';
function dayTotal(st, date, k) {
  const doc = st[base + '/days/' + date];
  if (!doc || !doc.c) return 0;
  return Object.values(doc.c).reduce((s, slot) => s + (Number(slot[k]) || 0), 0);
}
const go = async (page, hash) => { await page.evaluate(h => { location.hash = h; }, hash); await page.waitForTimeout(80); };
const text = page => page.locator('#view').innerText();

(async () => {
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch();
  let snapshot;
  try {
    console.log('1. Fresh start, tapping, undo, batch, refresh');
    {
      const { page, ctx } = await newPage(browser, { time: '2026-11-26T10:00:00Z' });
      ok((await page.locator('.top-d').innerText()).indexOf('Thu 26 Nov 2026') === 0, 'header shows London date Thu 26 Nov 2026');
      eq(await val(page, 'out_new'), 0, 'outbound DMs start at zero');
      eq(await page.locator('.hero-n').innerText(), '0', 'total activity starts at zero');
      await tap(page, 'out_new'); await tap(page, 'out_new'); await tap(page, 'out_new');
      await tap(page, 'out_new', 5);
      eq(await val(page, 'out_new'), 8, '+1 ×3 and +5 gives 8');
      await page.locator('#view [data-key="ctr-out_new"] [data-act="undo"]').click();
      eq(await val(page, 'out_new'), 3, 'one-tap undo reverts the +5');
      await page.locator('#view [data-key="ctr-out_new"] [data-act="undo"]').click();
      eq(await val(page, 'out_new'), 2, 'undo again reverts one +1');
      await tap(page, 'in_new', 10);
      eq(await page.locator('.hero-n').innerText(), '12', 'running total activity = 12');
      await saved(page);
      await page.reload(); await ready(page);
      eq(await val(page, 'out_new'), 2, 'outbound DMs survive a refresh');
      eq(await val(page, 'in_new'), 10, 'inbound DMs survive a refresh');
      const st = await store(page);
      eq(dayTotal(st, '2026-11-26', 'out_new'), 2, 'stored under 2026-11-26');
      // manual correction
      await page.locator('#view [data-key="ctr-in_new"] .ctr-val').click();
      await page.fill('#count-v', '15');
      await page.locator('#sheet button[type="submit"]').click();
      eq(await val(page, 'in_new'), 15, 'manual correction sets the count to 15');
      await saved(page);
      await page.reload(); await ready(page);
      eq(await val(page, 'in_new'), 15, 'correction survives refresh');
      snapshot = await store(page);
      await ctx.close();
    }

    console.log('2. Midnight rollover (UK time) and next-morning open');
    {
      const { page, ctx } = await newPage(browser, { time: '2026-11-26T23:59:30Z', store: snapshot });
      eq(await val(page, 'out_new'), 2, 'late evening still shows the 26th (2 DMs)');
      await tap(page, 'out_new');
      eq(await val(page, 'out_new'), 3, 'tap at 23:59 counts on the 26th');
      await saved(page);
      await page.clock.setSystemTime(new Date('2026-11-27T00:00:03Z'));
      await page.waitForFunction(() => document.querySelector('.top-d').textContent.indexOf('Fri 27 Nov') === 0, null, { timeout: 5000 });
      eq(await val(page, 'out_new'), 0, 'after midnight counters show zero for the 27th');
      await tap(page, 'out_new');
      await saved(page);
      const st = await store(page);
      eq(dayTotal(st, '2026-11-26', 'out_new'), 3, 'the 26th keeps its 3 DMs (never reset)');
      eq(dayTotal(st, '2026-11-27', 'out_new'), 1, 'the new tap is stored on the 27th');
      snapshot = st;
      await ctx.close();
      const p2 = await newPage(browser, { time: '2026-11-28T09:00:00Z', store: snapshot });
      ok((await p2.page.locator('.top-d').innerText()).indexOf('Sat 28 Nov 2026') === 0, 'opening at 9am next day shows Sat 28 Nov');
      eq(await val(p2.page, 'out_new'), 0, 'and counters start at zero');
      await go(p2.page, '#history');
      await p2.page.locator('.chip[data-v="last7"]').click();
      const h = await text(p2.page);
      ok(/Thu 26 Nov 2026\s+\d+\s+3/.test(h.replace(/\t/g, ' ')), 'history lists Thu 26 Nov with 3 outbound DMs');
      await p2.ctx.close();
    }

    console.log('3. GMT/BST boundaries');
    for (const [iso, want] of [['2026-07-01T23:30:00Z', 'Thu 2 Jul 2026'], ['2026-03-29T00:30:00Z', 'Sun 29 Mar 2026'], ['2026-03-29T23:30:00Z', 'Mon 30 Mar 2026'], ['2026-10-24T23:30:00Z', 'Sun 25 Oct 2026'], ['2026-10-25T23:30:00Z', 'Sun 25 Oct 2026'], ['2026-10-26T00:10:00Z', 'Mon 26 Oct 2026']]) {
      const { page, ctx } = await newPage(browser, { time: iso });
      ok((await page.locator('.top-d').innerText()).indexOf(want) === 0, iso + ' → ' + want);
      if (iso === '2026-07-01T23:30:00Z') {
        await tap(page, 'out_new'); await saved(page);
        const st = await store(page);
        eq(dayTotal(st, '2026-07-02', 'out_new'), 1, '00:30 BST tap is filed under 2 July, not 1 July');
      }
      await ctx.close();
    }

    console.log('4. Editing history, analytics follow');
    {
      const { page, ctx } = await newPage(browser, { time: '2026-11-28T09:05:00Z', store: snapshot });
      await go(page, '#history');
      await page.locator('.cd[data-date="2026-11-25"]').click();
      await page.waitForSelector('#ed-out_new');
      await page.fill('#ed-out_new', '40');
      await page.locator('#ed-out_new').press('Enter');
      await page.locator('#ed-out_replied').fill('8');
      await page.locator('#ed-out_replied').press('Enter');
      await page.waitForTimeout(150);
      await page.locator('#sheet [data-act="close-sheet"]').first().click();
      await saved(page);
      const st = await store(page);
      eq(dayTotal(st, '2026-11-25', 'out_new'), 40, 'past day corrected to 40 outbound DMs');
      await go(page, '#analytics');
      await page.locator('.chip[data-v="last7"]').click();
      const a = await page.locator('[data-key="fun-out"]').innerText();
      ok(/Outbound DMs: 44/.test(a), 'analytics outbound DMs over last 7 days = 40 + 3 + 1 = 44');
      ok(/Replies: 8/.test(a) && /18\.2%/.test(a), 'reply rate 8/44 = 18.2%');
      ok(/N\/A/.test(await page.locator('[data-key="fun-re"]').innerText()), 'reactivation rates show N/A with a zero denominator');
      snapshot = st;
      await ctx.close();
    }

    console.log('5. Booked calls: add, edit without double count, source change, no-show, won + cash');
    {
      const { page, ctx } = await newPage(browser, { time: '2026-11-26T11:00:00Z', store: snapshot, viewport: { width: 1280, height: 900 } });
      await go(page, '#calls');
      await page.locator('#view [data-act="call-add"]').first().click();
      await page.fill('#c-name', 'Sarah Khan');
      await page.fill('#c-user', '@sarah.builds');
      await page.fill('#c-adate', '2026-11-27');
      await page.fill('#c-atime', '14:00');
      await page.locator('#sheet button[type="submit"]').click();
      await go(page, '#home');
      eq(await val(page, 'out_booked'), 1, 'adding an outbound appointment increments outbound calls booked');
      eq(await val(page, 'in_booked'), 0, 'inbound calls booked unchanged');
      await go(page, '#calls');
      await page.locator('.chip[data-v="all"]').click();
      await page.locator('[data-act="calls-tab"][data-v="all"]').click();
      await page.locator('#view [data-act="call-edit"]').first().click();
      await page.fill('#c-notes', 'Wants a WhatsApp reminder');
      await page.locator('#sheet button[type="submit"]').click();
      await go(page, '#home');
      eq(await val(page, 'out_booked'), 1, 'editing the appointment does not double count');
      await go(page, '#calls');
      await page.locator('#view [data-act="call-edit"]').first().click();
      await page.locator('#sheet .seg-o:has(input[value="in"])').click();
      await page.locator('#sheet button[type="submit"]').click();
      await go(page, '#home');
      eq(await val(page, 'out_booked'), 0, 'changing source moves the booking off outbound');
      eq(await val(page, 'in_booked'), 1, '…and onto inbound (still one booking)');
      await go(page, '#calls');
      await page.locator('[data-act="calls-tab"][data-v="all"]').click();
      await page.selectOption('#view select[data-change="call-att"]', 'No-Show');
      await page.waitForTimeout(100);
      const tiles = await page.locator('[data-key="calls-tiles"]').innerText();
      ok(/Calls booked\s*1/.test(tiles), 'calls booked stays 1 after a no-show');
      ok(/No-shows\s*1/.test(tiles), 'no-show recorded');
      // second call: won with partial cash
      await page.locator('#view [data-act="call-add"]').first().click();
      await page.fill('#c-name', 'Tom Reeves');
      await page.fill('#c-user', 'tomreeves');
      await page.fill('#c-adate', '2026-11-26');
      await page.fill('#c-atime', '16:00');
      await page.locator('#sheet button[type="submit"]').click();
      await page.locator('[data-act="calls-tab"][data-v="all"]').click();
      const row = page.locator('#view tr:has-text("Tom Reeves")');
      await row.locator('select[data-change="call-out"]').selectOption('Won');
      await page.fill('#s-deal', '3000');
      await page.fill('#s-cash', '1000');
      await page.locator('#sheet button[type="submit"]').click();
      let t2 = await page.locator('[data-key="calls-tiles"]').innerText();
      ok(/Deal value\s*£3,000/.test(t2), 'deal value £3,000');
      ok(/Cash collected\s*£1,000/.test(t2), 'cash collected £1,000 kept separate from deal value');
      ok(/Showed\s*1/.test(t2) && /Deals won\s*1/.test(t2), 'won deal marks attendance Showed (Showed and Won are separate fields)');
      await row.locator('[data-act="call-edit"]').click();
      await page.fill('#c-cash', '2000');
      await page.locator('#sheet button[type="submit"]').click();
      t2 = await page.locator('[data-key="calls-tiles"]').innerText();
      ok(/Cash collected\s*£2,000/.test(t2), 'cash collected updates to £2,000');
      ok(/Calls booked\s*2/.test(t2), 'two unique calls booked');
      // reschedule keeps original booking date
      await page.locator('#view tr:has-text("Sarah Khan") select[data-change="call-att"]').selectOption('Rescheduled');
      await page.fill('#r-date', '2026-12-01');
      await page.fill('#r-time', '10:00');
      await page.locator('#sheet button[type="submit"]').click();
      await page.locator('#view tr:has-text("Sarah Khan") [data-act="call-edit"]').click();
      const sh = await page.locator('#sheet').innerText();
      ok(/Booked Thu 26 Nov 2026/.test(sh) && /first appointment Fri 27 Nov 14:00/.test(sh) && /rescheduled 1×/.test(sh), 'reschedule keeps booking date and original appointment in history');
      await page.locator('#sheet [data-act="close-sheet"]').first().click();
      // reactivation-assisted booking counted once
      await go(page, '#reactivation');
      await page.locator('#view [data-key="ctr-re_booked"] [data-act="book"]').click();
      await page.locator('#sheet [data-act="book-re"][data-v="out"]').click();
      eq(await val(page, 're_booked'), 1, 'reactivation booking counted on the reactivation tab');
      await go(page, '#home');
      eq(await val(page, 'out_booked'), 2, '…and under its original outbound source (Tom + reactivated lead = 2 outbound)');
      ok(/^3$/.test((await page.locator('.kpi').first().locator('.kpi-v').innerText()).trim()), 'total unique calls booked today = 3 (no double count)');
      await saved(page);
      snapshot = await store(page);
      const calls = Object.keys(snapshot).filter(k => k.indexOf(base + '/calls/') === 0).length;
      eq(calls, 3, 'three call records stored');
      await ctx.close();
    }

    console.log('6. Lead follow-ups');
    {
      const { page, ctx } = await newPage(browser, { time: '2026-11-26T12:00:00Z', store: snapshot });
      await go(page, '#leads');
      await page.locator('#view [data-act="lead-add"]').first().click();
      await page.fill('#l-user', 'https://www.tiktok.com/@gym.owner.uk?lang=en');
      await page.fill('#l-next', '2026-11-25');
      await page.locator('#sheet button[type="submit"]').click();
      const lt = await text(page);
      ok(/Overdue/.test(lt) && /@gym\.owner\.uk/.test(lt), 'lead parsed from a profile link and grouped as Overdue');
      ok((await page.locator('a.tt').first().getAttribute('href')) === 'https://www.tiktok.com/@gym.owner.uk', 'username links to the TikTok profile');
      await go(page, '#home');
      ok(/1 overdue/.test(await page.locator('.kpis').innerText()), 'homepage shows 1 overdue follow-up');
      const before = await val(page, 'out_fu1');
      await page.locator('[data-key="attn"] [data-act="lead-fu"]').first().click();
      ok(await page.locator('#sheet input[name="metric"][value="out_fu1"]').isChecked(), 'follow-up defaults to outbound follow-up 1');
      await page.locator('#sheet button[type="submit"]').click();
      eq(await val(page, 'out_fu1'), before + 1, 'Followed up increments outbound follow-up 1');
      ok(/0 overdue/.test(await page.locator('.kpis').innerText()), 'lead no longer overdue');
      await go(page, '#leads');
      ok(/Upcoming/.test(await text(page)), 'lead moved to Upcoming (next follow-up in 2 days)');
      await page.locator('#view [data-act="lead-done"]').first().click();
      ok(/1 completed/.test(await page.locator('[data-key="lead-sum"]').innerText()), 'mark complete moves it to Completed');
      await page.fill('#lead-search', 'gym');
      ok(/@gym\.owner\.uk/.test(await text(page)), 'search finds the lead');
      await saved(page);
      snapshot = await store(page);
      await ctx.close();
    }

    console.log('7. Save failure, offline journal, recovery');
    {
      const { page, ctx } = await newPage(browser, { time: '2026-11-26T13:00:00Z', store: snapshot });
      const start = await val(page, 'out_new');
      await page.evaluate(() => localStorage.setItem('__mockfail', 'unavailable'));
      await tap(page, 'out_new'); await tap(page, 'out_new');
      await page.waitForFunction(() => /Offline/.test(document.querySelector('.top .sync').textContent), null, { timeout: 8000 });
      ok(true, 'status shows Offline when saves fail');
      await page.reload(); await page.waitForTimeout(600);
      eq(await val(page, 'out_new'), start + 2, 'unsaved taps survive a refresh while offline');
      await page.evaluate(() => localStorage.removeItem('__mockfail'));
      await saved(page);
      const st = await store(page);
      eq(dayTotal(st, '2026-11-26', 'out_new'), start + 2, 'taps reach storage once the connection is back');
      snapshot = st;
      await ctx.close();
    }

    console.log('8. Two devices at once (separate counter slots)');
    {
      const { page: a, ctx } = await newPage(browser, { time: '2026-11-26T14:00:00Z', store: snapshot });
      const { page: b } = await newPage(browser, { context: ctx });
      const start = await val(a, 'in_conv');
      await tap(a, 'in_conv'); await tap(b, 'in_conv'); await tap(a, 'in_conv'); await tap(b, 'in_conv'); await tap(b, 'in_conv');
      await saved(a); await saved(b);
      await a.waitForTimeout(400);
      eq(await val(a, 'in_conv'), start + 5, 'device A sees all 5 taps');
      eq(await val(b, 'in_conv'), start + 5, 'device B sees all 5 taps');
      eq(dayTotal(await store(a), '2026-11-26', 'in_conv'), start + 5, 'storage holds 5, nothing overwritten');
      snapshot = await store(a);
      await ctx.close();
    }

    console.log('9. Weekly scorecard, copy and CSV');
    {
      const { page, ctx } = await newPage(browser, { time: '2026-11-27T10:00:00Z', store: snapshot });
      await go(page, '#scorecard');
      const sc = await text(page);
      ok(/Week 23 Nov – 29 Nov|Mon 23 Nov – Sun 29 Nov 2026/.test(sc), 'scorecard covers Mon 23 – Sun 29 Nov');
      await page.locator('[data-act="sc-copy"]').click();
      await page.waitForTimeout(200);
      let report = '';
      try { report = await page.evaluate(() => navigator.clipboard.readText()); } catch (e) { report = ''; }
      if (!report && await page.locator('#copy-area').count()) report = await page.locator('#copy-area').inputValue();
      ok(/SETTER OS · Weekly Scorecard/.test(report) && /New outbound DMs: 46/.test(report), 'copied report includes outbound DMs for the week (46)');
      ok(/Calls booked: 3 unique \(inbound 1, outbound 2\), of which 1 reactivation-assisted/.test(report), 'report shows unique calls with reactivation-assisted included once');
      ok(/Deals won: 1 · Closing rate 100% \(1\/1 showed\)/.test(report), 'report shows deals won and closing rate');
      await page.locator('[data-act="sc-csv"]').click();
      await page.waitForTimeout(200);
      const dl = await page.evaluate(() => window.__downloads);
      ok(dl.length === 1 && /^setter-os-week-2026-11-23\.csv$/.test(dl[0].filename) && /Metric,Mon 23 Nov/.test(dl[0].data), 'CSV export produced the weekly file');
      await page.locator('[data-act="settings"]').click();
      await page.locator('[data-act="export-json"]').click();
      await page.waitForTimeout(200);
      const dl2 = await page.evaluate(() => window.__downloads);
      const backup = JSON.parse(dl2[dl2.length - 1].data);
      ok(backup.app === 'SETTER OS' && backup.days['2026-11-26'].counts.out_new >= 5 && backup.calls.length === 3 && backup.leads.length === 1, 'full JSON backup contains days, calls and leads');
      await ctx.close();
    }

    console.log('10. Clean start for a brand-new user');
    {
      const { page, ctx } = await newPage(browser, { time: '2026-11-26T09:00:00Z' });
      const st = await store(page);
      eq(Object.keys(st).length, 0, 'nothing is written until you tap (no demo data)');
      ok(/Welcome to SETTER OS/.test(await text(page)), 'first-run guide shown');
      await go(page, '#analytics');
      ok((await text(page)).split('N/A').length > 10, 'empty analytics show N/A instead of fake percentages');
      for (const r of ['#activity', '#reactivation', '#leads', '#calls', '#history', '#scorecard']) { await go(page, r); }
      await ctx.close();
    }
  } catch (e) {
    failures++;
    console.error('Test crashed:', e);
  }
  eq(errors.length, 0, 'no page errors' + (errors.length ? ': ' + errors.slice(0, 5).join(' | ') : ''));
  await browser.close();
  server.close();
  console.log('\n' + passes + ' passed, ' + failures + ' failed');
  process.exit(failures ? 1 : 0);
})();
