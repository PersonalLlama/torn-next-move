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
