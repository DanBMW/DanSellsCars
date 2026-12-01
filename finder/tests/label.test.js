/* node finder/tests/label.test.js : saved search names, and one score per car on the same criteria */
globalThis.window = globalThis;
const fs = require('fs'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..', '..');
eval(fs.readFileSync(path.join(root, 'stock-core.js'), 'utf8'));
eval(fs.readFileSync(path.join(root, 'swipe-drive', 'match-core.js'), 'utf8'));
const FS = require('../finder-score.js');
let n = 0; const t = (name, fn) => { fn(); n++; console.log('ok', name); };
const L = FS.searchLabel;
t('model first: hybrid X3 under £550/m', () => assert.strictEqual(L({ budget_type: 'monthly', monthly_gbp: 550, body: ['suv'], fuel: ['hybrid'], models: ['X3'], specs: ['feat:pano'] }), 'Hybrid X3 under \u00a3550/m'));
t('the X3 case from the preview no longer reads SUV, Electric, Hybrid', () => { const s = L({ budget_type: 'monthly', monthly_gbp: 550, body: ['suv'], fuel: ['electric', 'hybrid'], models: ['X3'] }); assert.ok(/^X3 under/.test(s), s); assert.ok(!/SUV|,/.test(s), s); });
t('no model: fuel and shape', () => assert.strictEqual(L({ budget_type: 'cash', cash_gbp: 30000, body: ['suv'], fuel: ['electric'] }), 'Electric SUV under \u00a330k'));
t('two models', () => assert.strictEqual(L({ flexible: true, models: ['X5', 'X7'] }), 'X5 or X7'));
t('brand new', () => assert.strictEqual(L({ budget_type: 'monthly', monthly_gbp: 400, models: ['i4'], new_used: 'new' }), 'New i4 under \u00a3400/m'));
t('nothing set', () => assert.strictEqual(L({}), 'BMW'));
t('flexible budget leaves the budget out', () => assert.strictEqual(L({ flexible: true, budget_type: 'monthly', monthly_gbp: 550, models: ['X3'] }), 'X3'));
t('short, no dashes', () => { const s = L({ budget_type: 'cash', cash_gbp: 125500, fuel: ['diesel'], models: ['5 Series', 'X5', 'X7'], new_used: 'new' }); assert.ok(s.length <= 40, s); assert.ok(!/[-\u2013\u2014]/.test(s), s); });
/* consistency: the ranking and a single score call agree for every car on the same criteria */
globalThis.ctDetails = JSON.parse(fs.readFileSync(path.join(root, 'automation', 'car-details.json'), 'utf8'));
const d = JSON.parse(fs.readFileSync(path.join(root, 'lookup', 'std-stock.json'), 'utf8'));
const cars = Object.values(d.cars).map((c) => Object.assign(c, { kind: 'used', id: c.reg }));
t('rank and score give the same match % on the same criteria', () => { const r = { budget_type: 'monthly', monthly_gbp: 550, body: ['suv'], fuel: ['hybrid'], models: ['X3'], specs: ['feat:heated', 'sp:carplay', 'feat:pano'], specs_must: ['feat:heated'] };
  FS.rank(cars, r).list.forEach((x) => assert.strictEqual(FS.score(x.car, r).pct, x.s.pct, x.car.reg)); });
t('adding a spec changes the score, so Revvy and the results must share the criteria', () => { const a = { body: ['suv'], fuel: ['hybrid'], models: ['X3'] }, b = Object.assign({}, a, { specs: ['feat:pano'] });
  const ra = FS.rank(cars, a), rb = FS.rank(cars, b); assert.ok(ra.list.some((x) => { const y = rb.list.find((z) => z.car === x.car); return y && y.s.pct !== x.s.pct; })); assert.notStrictEqual(FS.searchKey(a), FS.searchKey(b)); });
t('spec names carry no hyphens', () => { assert.strictEqual(FS.specLabel('feat:hud'), 'Head up display'); globalThis.ctMatch.specOptions().forEach((o) => assert.ok(!/-/.test(FS.specLabel(o.key)), o.key)); });
console.log(n + ' passed');
