const { chromium } = require('playwright'), { demoData } = require('./demo.js'), A = require('assert'), fs = require('fs'), http = require('http'), path = require('path');
(async () => {
  const srv = http.createServer((q, r) => { let p = q.url.split('?')[0]; if (p === '/') p = '/index.html'; try { const b = fs.readFileSync(path.join(__dirname, '../docs', p)); r.setHeader('content-type', { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png' }[path.extname(p)] || 'application/manifest+json'); r.end(b); } catch (e) { r.statusCode = 404; r.end(); } }).listen(8123);
  const br = await chromium.launch({ channel: 'chrome', args: ['--no-sandbox'] });
  const errs = [], reqs = []; let mode = 'ok';
  const open = async (w, h, url, dark) => { const c = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1.5, colorScheme: dark ? 'dark' : 'light', hasTouch: w < 600, isMobile: w < 600, serviceWorkers: 'block' }); const p = await c.newPage(); p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && errs.push(m.text()));
    await c.route('https://api.torn.com/**', rt => { const u = new URL(rt.request().url()), d = demoData(Date.now()), k = u.pathname.replace('/v2/', ''); reqs.push(k + ' ' + (u.searchParams.get('selections') || u.searchParams.get('cat') || '')); let b;
      if (mode === 'bad') b = { error: { code: 2, error: 'Incorrect key' } };
      else if (k === 'key/info') b = { info: { selections: { user: ['profile', 'bars', 'cooldowns', 'refills', 'travel', 'money', 'education', 'organizedcrime', 'missions', 'merits', 'battlestats', 'gym', 'job', 'faction', 'notifications', 'icons', 'stocks', 'virus', 'workstats', 'networth', 'inventory', 'log', 'perks', 'property', 'skills', 'bazaar', 'properties', 'jobpoints', 'equipment', 'personalstats'] }, access: { level: 4, type: 'Full Access' } } };
      else if (k === 'user/personalstats') b = { personalstats: { attacking: { attacks: { won: 120, lost: 9 }, elo: 0 }, drugs: { xanax: 44 } } };
      else if (k === 'user' && /perks/.test(u.searchParams.get('selections'))) b = { ...d.user, properties: [{ ...d.user.property, status: 'in_use' }], jobpoints: { jobs: { army: 3, law: 0 }, companies: [{ company: { id: 1, name: 'Oil Rig' }, points: 7 }] }, equipment: [{ id: 1, name: 'AK-47' }] };
      else if (k === 'user') { b = d.user; b.profile.name = '<img src=x onerror=alert(1)>'; }
      else if (k === 'torn') b = { education: d.g.education, gyms: d.g.gyms, museum: d.g.museum, merits: d.g.merits };
      else if (k === 'torn/stocks') b = { stocks: d.g.stocks };
      else if (k === 'torn/items') b = { items: d.g.items.map(i => ({ ...i, value: { market_price: i.price, shops: Object.entries(i.abroad || {}).map(([country, buy_price]) => ({ country, shop: 'x', buy_price })) } })) };
      else if (k === 'torn/properties') b = { properties: d.g.homes };
      else if (k === 'torn/bank') b = { bank: d.g.bank };
      else if (k === 'market/pointsmarket') b = { pointsmarket: [{ id: 1, cost: 32000 }, { id: 2, cost: 31000 }] };
      else if (k === 'user/inventory') b = { inventory: { items: u.searchParams.get('cat') === 'Drug' ? [{ id: 206, amount: 3 }] : [], timestamp: 1 } };
      else if (k === 'user/log' && u.searchParams.get('log') === '4915') b = { log: [{ details: { id: 4915 } }] };
      else if (k === 'user/log' && u.searchParams.get('log')) b = { log: [{ details: { id: 8371 }, data: {} }, { details: { id: 4200 }, data: { quantity: 40 } }] };
      else if (k === 'user/log') b = { log: [{ id: 'a', timestamp: Date.now() / 1000 | 0, details: { id: 1, title: 'Gym train strength', category: 'Gym' }, data: {} }] };
      rt.fulfill({ json: b, headers: { 'access-control-allow-origin': '*' } }); });
    await p.goto(url || 'http://localhost:8123/'); return p; };
  const fit = async (p, n) => { const o = await p.evaluate(() => ({ s: document.documentElement.scrollWidth, w: innerWidth, small: [...document.querySelectorAll('button,.btn,.go,.grid a,nav button')].filter(e => e.offsetParent && e.getBoundingClientRect().height < 31).length })); A(o.s <= o.w, n + ' overflows ' + o.s); A.equal(o.small, 0, n); };
  fs.mkdirSync('shots', { recursive: true });
  let p = await open(390, 844); await p.screenshot({ path: 'shots/setup.png' }); await fit(p, 'setup');
  await p.fill('#keyin', 'short'); await p.click('#keyform .btn'); A.match(await p.textContent('#keyerr'), /16 letters/);
  mode = 'bad'; await p.fill('#keyin', 'abcdefghij123456'); await p.click('#keyform .btn'); await p.waitForFunction(() => /recognise/.test(document.body.textContent)); A.equal(await p.evaluate(() => localStorage.getItem('tnm.key')), null);
  mode = 'ok'; reqs.length = 0; await p.fill('#keyin', 'abcdefghij123456'); await p.click('#keyform .btn'); await p.waitForSelector('.then'); await p.waitForTimeout(800);
  console.log(reqs.length, reqs); A.equal(await p.evaluate(() => document.querySelectorAll('img').length), 0); A(await p.evaluate(() => !!localStorage.getItem('tnm.key')));
  A.match(await p.textContent('main'), /You have 3\./);
  const t1 = await p.textContent('.hero h1'); await p.click('.hero [data-for=hour]'); A.notEqual(await p.textContent('.hero h1'), t1); await p.click('[data-act=unhide]'); A.equal(await p.textContent('.hero h1'), t1);
  await p.click('.then summary >> nth=0'); await p.evaluate(() => render()); A(await p.evaluate(() => document.querySelector('.then details').open)); A(await p.isChecked('#tick-wheel') && await p.isDisabled('#tick-wheel')); A.match(await p.textContent('.checks'), /40 of 100/); await p.check('#tick-city'); await p.fill('#newtask', '<b>water</b> plants'); await p.click('#taskform button'); A.match(await p.textContent('.checks'), /<b>water<\/b> plants/);
  await p.click('#gear'); await p.screenshot({ path: 'shots/settings.png' }); await p.selectOption('#set-open', 'pda'); await p.fill('#set-buyName', '<i>Boat</i>'); await p.fill('#set-buyAmount', '5.5m'); await p.fill('#set-buyDate', '2099-01-26'); await p.click('#setform .btn[value=save]'); A.match(await p.getAttribute('.hero .howto a', 'href'), /^tornpda:\/\/www\.torn\.com/);
  await p.reload(); await p.waitForSelector('.then'); A(await p.isChecked('#tick-city'));
  await p.click('#nav [data-tab=progress]'); A.match(await p.textContent('main'), /Gym train strength/); A.match(await p.textContent('main'), /Missing: Sauna, Medium Pool \(has Small Pool\), Medium Vault/);
  await p.click('[data-act=copy]'); const sm = await p.inputValue('#summary'); console.log(sm); A(!/abcdefghij|onerror|undefined|NaN|Landlord|null/.test(sm)); A.match(sm, /attacks won 120/); A.match(sm, /Oil Rig 7/); A.match(sm, /AK-47/); A.match(sm, /Properties: Villa \(not in your name, in use/); A.match(sm, /Xanax \u00d7 3/); A.match(await p.textContent('[data-act=copy]'), /Cop/);
  await p.click('#nav [data-tab=money]'); A.match(await p.textContent('.advisor'), /\$5\.5m is set aside for <i>Boat<\/i> on Jan 26/); await p.click('#nav [data-tab=progress]');
  await p.click('#gear'); await p.click('dialog [data-act=forget]'); await p.click('dialog [data-act=forget]'); A.equal(await p.evaluate(() => localStorage.getItem('tnm.key')), null); await p.waitForSelector('#keyform');
  const f = 'file://' + path.join(__dirname, 'dist/preview/index.html');
  for (const [w, h, n, dk] of [[360, 780, 'phone', 0], [1280, 860, 'desk', 0], [390, 844, 'dark', 1]]) { p = await open(w, h, f, dk); for (const t of ['now', 'progress', 'money', 'links', 'tools']) { await p.click(`#nav [data-tab=${t}]`); await p.evaluate(() => document.querySelectorAll('.how, .then > li:nth-child(-n+2) > details').forEach((d, i) => d.open = i < 6)); await fit(p, n + t); await p.screenshot({ path: `shots/${n}-${t}.png`, fullPage: n !== 'dark' }); } await p.fill('#toolq', 'racing'); A.equal(await p.locator('.tools li').count() >= 3, true); }
  p = await open(360, 780, f); await p.click('#nav [data-tab=money]'); await p.evaluate(() => { D.user.money.city_bank = null; D.user.money.wallet = 4e8; D.user.money.cayman_bank = 5e7; set.buyAmount = 3e7; set.buyName = 'New home'; set.buyDate = '2030-01-26'; render(); }); A.match(await p.textContent('.advisor'), /Do this for about/); await fit(p, 'advisor'); await p.screenshot({ path: 'shots/advisor.png' , fullPage: true });
  await p.evaluate(() => { set.buyAmount = 0; D.user.money.wallet = 2e6; D.user.money.city_bank = { amount: 2e7, profit: 1e6, duration: 30, until: Date.now() / 1000 + 9e5 }; D.user.money.cayman_bank = 9e8; D.user.profile.status = { state: 'Abroad' }; D.user.travel = { destination: 'Cayman Islands', arrival_at: Date.now() / 1000 - 60 }; render(); }); A.match(await p.textContent('.blocks'), /Best set to buy/); await fit(p, 'blocks'); await p.screenshot({ path: 'shots/blocks.png', fullPage: true });
  await p.click('#nav [data-tab=now]'); A.match(await p.textContent('.hero h1'), /You can afford/); await fit(p, 'blocksnow'); await p.screenshot({ path: 'shots/blocksnow.png', fullPage: true });
  // single-file copy, opened straight from disk
  p = await open(390, 844, 'file://' + path.join(__dirname, 'dist/next-move.html')); await p.fill('#keyin', 'abcdefghij123456'); await p.click('#keyform .btn'); await p.waitForSelector('.then');
  console.log('errors', errs); A.equal(errs.length, 0); console.log('ui ok'); await br.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
