const E = require('./engine.js'), { demoData } = require('./demo.js'), A = require('assert'), now = Date.UTC(2026, 11, 24, 23, 5), S = { ...E.DEFAULTS };
const mk = f => { const d = demoData(now); f && f(d.user, d); return d; }, ids = (d, s = S, t = now) => E.advise(d, s, t), top = r => r.now[0].id;
const has = (r, id) => r.now.some(a => a.id === id);
let r = ids(mk()); console.log(r.now.map(a => a.score + ' ' + a.title + ' | ' + a.why).join('\n'));
A(has(r, 'cash') && has(r, 'oc-item') && has(r, 'dividend') && !has(r, 'education'));
A.equal(top(ids(mk(u => { u.bars.happy.current = 9000; }))), 'energy-gym');
r = ids(mk(u => { u.profile.status = { state: 'Traveling' }; u.travel = { destination: 'Japan', arrival_at: now / 1000 + 3000 }; })); A(!has(r, 'energy-gym') && r.later.some(a => a.id === 'energy-gym') && r.place.state === 'Traveling');
r = ids(mk(u => { u.profile.status = { state: 'Abroad' }; u.travel = { destination: 'Japan', arrival_at: now / 1000 - 30 }; })); A.equal(top(r), 'abroad');
r = ids(mk(u => { u.profile.status = { state: 'Hospital', until: now / 1000 + 600 }; })); A.equal(top(r), 'hospital');
r = ids(mk(u => { u.profile.status = { state: 'Hospital', until: now / 1000 - 5 }; })); A.equal(r.place.state, 'Okay');
r = ids(mk(u => { u.profile.level = 6; })); A(has(r, 'energy-attack') && !has(r, 'drug') && !has(r, 'travel') && !has(r, 'energy-gym'));
r = ids(mk(u => { u.bars.energy.current = 5; u.bars.energy.full_time = 17000; })); A(has(r, 'refill-e'));
r = ids(mk(u => { u.education.current = null; u.job = null; u.faction = null; delete u.organizedCrime; })); A(has(r, 'education') && has(r, 'job') && has(r, 'faction') && !has(r, 'oc'));
r = ids(mk(u => { u.organizedCrime = null; })); A(has(r, 'oc'));
r = ids(mk(), { ...S, stacking: true }); A(!has(r, 'energy-gym'));
const cash = f => E.advise(mk(f), S, now).now.find(a => a.id === 'cash');
A.equal(cash(u => { u.money.wallet = 1e7; }), undefined); A(/Cayman/.test(cash(u => { u.money.wallet = 10000001; }).title)); A(/travel$/.test(cash().url));
A.equal(top(ids(mk(u => { u.profile.status = { state: 'Abroad' }; u.travel = { destination: 'Cayman Islands', arrival_at: now / 1000 - 30 }; }))), 'cash');
A(/bank\.php/.test(cash(u => { u.profile.level = 9; }).url));
// minimal data must not crash
E.advise({ t: now, user: {}, g: {} }, S, now); E.upcoming({ t: now, user: {}, g: {} }, S, now); E.milestones({ t: now, user: {}, g: {} }, S);
// every suggestion has at least two steps, and every link has a label and is https
const seen = new Set(), okSteps = (st, n) => { A(st.length >= 2, n + ' needs steps'); A(st.some(x => x[1]), n + ' needs a link'); st.forEach(x => { A(x[0] && !/undefined|NaN|null/.test(x.join(' ')), n + ': ' + x); if (x[1]) A(/^https:\/\//.test(x[1]) && x[2], n + ': ' + x); }); };
const cases = [mk(), mk(u => { u.profile.level = 6; u.education.current = null; u.job = null; u.faction = null; u.stocks = []; }), mk(u => { u.organizedCrime = null; u.bars.energy.current = 5; u.bars.nerve.current = 3; u.bars.life.current = 100; u.cooldowns.booster = 0; u.money.city_bank = null; u.bars.chain = { current: 50, timeout: 200 }; u.missions.givers[0].contracts.forEach(c => c.status = 'Available'); }), mk((u, d) => { u.bars.energy.current = 5; u.money.points = 4; d.inv = {}; u.money.city_bank.until = 5; }), mk((u, d) => { d.g.bank = null; u.money.city_bank = null; }), mk(u => { u.money.city_bank = null; u.money.wallet = 3e8; }), mk((u, d) => { d.g = {}; d.inv = null; u.education.current = null; }),
  ...['Hospital', 'Jail', 'Traveling', 'Abroad'].map(st => mk(u => { u.profile.status = { state: st, until: now / 1000 + 600 }; if (/Tr|Ab/.test(st)) u.travel = { destination: 'Cayman Islands', arrival_at: now / 1000 + (st === 'Abroad' ? -30 : 900) }; }))];
for (const d of cases) { const q = ids(d); q.now.concat(q.later).forEach(a => { seen.add(a.id); okSteps(a.steps, a.id); A.equal(a.url, a.steps.find(x => x[1])[1]); }); E.milestones(d, S).forEach(m => okSteps(m.steps, m.t)); if (d.g.items) E.travelPlan(d.g, S).forEach(t => okSteps(E.tripSteps(t), t.country)); E.stockPlan(d.user, d.g).filter(s => !s.ready).forEach(s => okSteps(E.stockSteps(s, null), s.acr)); }
// uses what the account already has
r = ids(mk()); const ac = id => r.now.find(a => a.id === id);
A.equal(ac('merits').title, 'Upgrade Nerve Bar'); // Education Length needs 3 and only 2 are available
A(/Shoplifting/.test(ac('nerve').steps[0][0]));
A.equal(E.fit(mk(), S).capacity, 16); A.equal(E.fit(mk(), { ...S, capacity: 21 }).capacity, 21);
let fx = E.fit(mk(u => { u.property = { modifications: ['Airstrip'], staff: [{ type: 'Pilot', amount: 1 }] }; }), S); A.deepEqual([fx.method, fx.capacity], ['Airstrip', 21]);
A.equal(E.fit(mk(u => { u.property = { modifications: ['Airstrip'], staff: [] }; }), S).method, 'Standard');
A(!has(ids(mk(u => { u.organizedCrime = null; u.faction.position = 'Recruit'; })), 'oc'));
A(!has(ids(mk(u => { u.merits.available = 1; u.merits.upgrades = [18, 24, 27, 1].map(id => ({ id, level: 3 })); })), 'merits') );
A(!has(ids(mk(u => { u.education.complete = [1, 2, 3, 4, 5, 6]; u.education.current = null; })), 'education'));
A.equal(E.owned(mk(u => { u.stocks = []; })).ticker, null); A.equal(E.owned(mk((u, d) => { u.stocks = []; d.unlocks = { ticker: true }; })).ticker, true);
A.equal(E.stockSteps(E.stockPlan(mk().user, mk().g)[0], true).length + 1, E.stockSteps(E.stockPlan(mk().user, mk().g)[0], null).length);
// planned purchase, Cayman timing and home
A.equal(E.parseMoney('45m'), 4.5e7); A.equal(E.parseMoney('$1.2B'), 1.2e9); A.equal(E.parseMoney('5,000,000'), 5e6); A.equal(E.parseMoney(''), 0); A.equal(E.parseMoney('abc'), 0);
const B = { ...S, buyName: 'a boat', buyAmount: 5e8, buyDate: '2027-01-20' }, rich = u => { u.money.cayman_bank = 1e9; u.stocks = []; }, T0 = Date.UTC(2026, 11, 3);
let z = E.moneyPlan(mk(rich), B, T0), cy = z.sources.find(c => c.kind === 'cayman'); A.equal(z.hold.cay, 5e8); A.equal(z.hold.short, 0); A(cy && cy.amount <= 5e8); A.equal(z.waitMonth, null);
A(z.moves.every(m => m.rate > 6)); A(Math.abs(z.moved - (11.4e6 + cy.amount - z.left)) < 2);
z = E.moneyPlan(mk(rich), B, Date.UTC(2026, 11, 29)); A(z.waitMonth); A(/Wait for the new month/.test(z.steps[0][0]));
z = E.moneyPlan(mk(), B, T0); A(z.hold.short > 4e8); A.deepEqual(z.moves, []);
A.equal(E.moneyPlan(mk(u => { rich(u); u.money.cayman_bank = 5e8; }), B, T0).sources.length, 0);
A(!has(ids(mk(rich), B), 'purchase')); r = ids(mk(rich), { ...B, buyDate: '2026-12-26' }); A(has(r, 'purchase')); okSteps(r.now.find(a => a.id === 'purchase').steps, 'purchase'); seen.add('purchase');
A.equal(E.caymanRate({ perks: { faction: ['+ 25% offshore banking interest'], job: [] } }), 7.5); A.equal(E.caymanRate({}), 6);
let hm = E.homeInfo(mk().user, mk().g); A.deepEqual(hm.missing, ['Sauna', 'Medium Pool (has Small Pool)', 'Medium Vault']); A.equal(hm.mine, false); A.equal(E.homeInfo({}, {}), null);
let sm = E.accountSummary(mk(), B, now); A(!/SamplePlayer|Landlord|undefined|NaN|null/.test(sm), sm); E.accountSummary({ t: now, user: {}, g: {} }, S, now);
// stock blocks while abroad
const abroad = c => mk(u => { u.profile.status = { state: 'Abroad' }; u.travel = { destination: c, arrival_at: now / 1000 - 30 }; u.money.cayman_bank = 9e8; }), T3 = Date.UTC(2026, 11, 3);
let bk = E.blockPlan(mk(u => { u.money.cayman_bank = 9e8; }), S, T3); A.equal(bk.budget, 911.4e6); A(bk.blocks > 1 && bk.total <= bk.budget && bk.left === bk.budget - bk.total); A.equal(bk.total, bk.buy.reduce((a, b) => a + b.cost, 0));
bk = E.blockPlan(abroad('Cayman Islands'), S, now); A(bk.buy.every(b => b.need * b.s.price <= b.cost)); A(bk.withdraw >= bk.total - bk.home && bk.withdraw <= 9e8); A(bk.steps.some(x => /^Open the bank here/.test(x[0]))); okSteps(bk.steps, 'blocks');
A.equal(E.blockPlan(abroad('Cayman Islands'), { ...S, buyAmount: 8e8 }, now).budget, 111.4e6);
r = ids(abroad('Cayman Islands')); A.equal(top(r), 'blocks'); A(!has(r, 'cash')); r.now.forEach(a => seen.add(a.id));
A(E.blockPlan(abroad('Japan'), S, now).steps.some(x => /^Fly to the Cayman/.test(x[0]))); A.equal(top(ids(abroad('Japan'))), 'abroad'); A(has(ids(abroad('Japan')), 'blocks'));
A(E.blockPlan(abroad('Cayman Islands'), S, Date.UTC(2026, 11, 30)).wait); { const d = abroad('Cayman Islands'); d.user.money.city_bank = null; A(!has(ids(d), 'blocks')); } A.equal(E.blockPlan(mk(), S, now).blocks, 0); A.equal(E.blockPlan({ t: now, user: {}, g: {} }, S, now), null); A(!has(ids(mk(u => { u.money.cayman_bank = 9e8; })), 'blocks'));
const all = [...require('fs').readFileSync(__dirname + '/engine.js', 'utf8').matchAll(/\badd\('([a-z-]+)', /g)].map(m => m[1]); A.deepEqual([...new Set(all)].filter(x => !seen.has(x)), []); console.log(seen.size + ' suggestion types checked');
// money advisor
const mp = f => E.moneyPlan(mk(f), S, now), kinds = p => p.moves.map(m => m.kind + (m.s ? m.s.acr : m.days));
let q = mp(); A.deepEqual(q.moves, []); A.equal(q.left, 11.4e6); A(q.bankUntil); // bank busy, nothing affordable
q = mp(u => { u.money.city_bank = null; }); A.deepEqual(kinds(q), ['bank90']); A.equal(q.moved, 11.4e6);
A(Math.abs(E.bankTerms(mk(u => { u.merits.upgrades = [{ id: 27, level: 10 }]; }).user, mk().g)[0].rate - 48) < 1e-9);
q = mp(u => { u.money.city_bank = null; u.money.wallet = 5e9; }); A(q.moves.filter(m => m.kind === 'bank').length === 1 && q.moves.find(m => m.kind === 'bank').amount <= 2e9); A(q.moved + q.left <= 5e9);
q = mp(u => { u.money.city_bank.until = 5; }); A(/Collect/.test(q.steps[0][0])); A.equal(q.moved, 11.4e6 + 20.74e6);
q = mp(u => { u.money.city_bank = null; u.money.cayman_bank = 1e8; }); A(q.sources.some(c => c.kind === 'cayman')); A(q.gain > 0);
q = mp(u => { u.money.cayman_bank = 1e7; }); A.equal(q.sources.length, 0); // nowhere better while the bank is busy
q = mp(u => { u.money.city_bank = null; u.stocks = [{ id: 9, shares: 180000, transactions: [], bonus: { available: false, increment: 1, progress: 15, frequency: 31 } }]; }); A(q.sources.some(c => c.kind === 'spare' && c.shares === 80000)); A(!q.sources.some(c => c.kind === 'block'));
q = mp((u, d) => { u.money.city_bank = null; d.g.bank = [{ days: 90, rate: 60 }]; }); A(q.sources.some(c => c.kind === 'block' && c.s.acr === 'TCT')); A(!q.sources.some(c => c.s && c.s.acr === 'WSU')); A(q.steps.findIndex(x => /Collect/.test(x[0])) < q.steps.findIndex(x => /Sell/.test(x[0])));
A.equal(E.moneyPlan({ t: now, user: {}, g: {} }, S, now), null);
r = ids(mk(u => { u.money.city_bank = null; })); A(has(r, 'invest') && !has(r, 'cash') && !has(r, 'bank'));
// bars
let b = E.bar({ current: 135, maximum: 150, increment: 5, interval: 600, tick_time: 240, full_time: 1440 }, now, now + 241000); A.equal(b.cur, 140);
b = E.bar({ current: 135, maximum: 150, increment: 5, interval: 600, tick_time: 240, full_time: 1440 }, now, now + 1440000); A.equal(b.cur, 150);
b = E.bar({ current: 900, maximum: 150, increment: 5, interval: 600, tick_time: 240, full_time: 0 }, now, now + 9e6); A.equal(b.cur, 900);
// stock increments: owning 1 block of 100k, next needs 200k more
const s = E.stockPlan(mk().user, mk().g).find(x => x.acr === 'TCT'); A.equal(s.inc, 1); A.equal(s.cost, 200000 * 340); A(Math.abs(s.roi - 1e6 / 31 * 365 / 68e6 * 100) < 1e-9);
A.equal(E.benefitValue('100 points', { point: 30000 }), 3e6); A.equal(E.benefitValue('10% off', {}), null);
const m = E.museumPlan(mk().g, mk().inv); A.equal(m[0].sets, 1); A.equal(m[1].sets, 0);
A.equal(E.money(1234567), '$1.23m'); A.equal(E.money(20000000), '$20m'); A.equal(E.money(100e6), '$100m'); A.equal(E.money(612400), '$612k'); A.equal(E.money(950), '$950'); A.equal(E.span(90 * 60000), '1h 30m');
console.log(E.travelPlan(mk().g, S).slice(0, 3).map(t => [t.country, t.profit, Math.round(t.hourly)])); console.log('ok');
