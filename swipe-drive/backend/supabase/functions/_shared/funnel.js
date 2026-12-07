/* Find my BMW funnel answers -> a SwipeToDrive customers row. Pure functions, shared by the funnel-lead edge function
   and the tests. Only known values pass; everything else is dropped. Every completed enquiry becomes a record (Dan's decision, 29 Oct). No messaging consent is recorded
   here: comms_consent stays empty unless the customer ticks the stock alert agreement (alert_consent). */
const SERIES = { '1': '1 Series', '2c': '2 Series', '2gc': '2 Series', '2at': '2 Series', '3': '3 Series', '3t': '3 Series', '4c': '4 Series', '4gc': '4 Series', '4cv': '4 Series',
  '5': '5 Series', '5t': '5 Series', '7': '7 Series', X1: 'X1', X2: 'X2', X3: 'X3', X4: 'X4', X5: 'X5', X6: 'X6', X7: 'X7', XM: 'XM', i4: 'i4', i5: 'i5', i7: 'i7',
  iX1: 'iX1', iX2: 'iX2', iX3: 'iX3', iX: 'iX', Z4: 'Z4' };
const FUEL = { petrol: 'petrol', diesel: 'diesel', hybrid: 'hybrid', phev: 'hybrid', electric: 'electric' };
const BODY = { suv: 'suv', saloon: 'saloon', touring: 'estate', coupe: 'coupe', gran_coupe: 'coupe', hatchback: 'hatchback' };
const SPEC = { heated: 'feat:heated', pano: 'feat:pano', hud: 'feat:hud', sound: 'feat:sound', keyless: 'feat:keyless', acc: 'feat:acc', xdrive: 'feat:xdrive', towbar: 'feat:towbar', seven: 'feat:seven' };
const MILES = { u6: 5000, '6to10': 8000, '10to15': 12500, '15plus': 18000 };
const WHEN = { now: 'now', month: 'month', quarter: 'quarter', browsing: 'browsing' };
const COLOURS = ['Black', 'White', 'Grey', 'Silver', 'Blue', 'Red', 'Green'];
export const CONSENT = "I agree that Dan of Dan Sells, Sidcup can contact me by WhatsApp, phone call or app notification when a car that matches my answers comes into stock. I can stop at any time by replying STOP on WhatsApp, or in SwipeToDrive under Me, Stock alerts.";
/* SwipeToDrive guest (browse first, no account): the wording the guest ticked in the app, word for word (app.js CONSENT_GUEST) */
export const CONSENT_GUEST = 'I agree that SwipeToDrive can contact me by WhatsApp, phone call, email or app notification about the cars I like, and when a car that matches my answers comes into stock. I can stop at any time by replying STOP on WhatsApp, or in SwipeToDrive under Me.';
export const GUEST_SRC = 'swipetodrive-guest';
/* Dan Sells Finder (finder/): the same guest lead, with the finder's own wording, word for word (finder/finder.js CONSENT and ENQ_CONSENT) */
export const FINDER_SRC = 'dan-sells-finder';
export const CONSENT_FINDER_ALERT = 'I agree that Dan of Dan Sells, Sidcup can contact me by WhatsApp or phone when a car that matches this search comes into stock. I can stop at any time by replying STOP on WhatsApp.';
export const CONSENT_FINDER_ENQ = 'Dan of Dan Sells, Sidcup can reply to me about this car by WhatsApp, phone or text.';
export function isGuestSrc(s) { return s === GUEST_SRC || s === FINDER_SRC; }
const G_BODY = ['small', 'hatchback', 'saloon', 'estate', 'suv', 'family', 'coupe'];
const G_FUEL = ['petrol', 'diesel', 'hybrid', 'phev', 'electric'];
const REG_OK = /^[A-Z0-9]{2,12}$/;
const arr = (a) => (Array.isArray(a) ? a : []).map(String).slice(0, 30);
const uniq = (a) => [...new Set(a)];
const num = (v, lo, hi) => { const n = Math.round(Number(v)); return Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
export function phone07(p) { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('44')) d = '0' + d.slice(2); return /^07\d{9}$/.test(d) ? d : null; }
/* any UK number the funnel accepted: mobile or landline, stored as 0 plus digits */
export function phoneUK(p) { let d = String(p || '').replace(/\D/g, ''); if (d.startsWith('44')) d = '0' + d.slice(2); return /^0\d{9,10}$/.test(d) ? d : null; }
export function validate(b) {
  b = b || {};
  if (b._gotcha) return 'spam';
  const name = String(b.name || '').trim();
  if (!name || name.length > 40 || /[<>@]/.test(name)) return 'name';
  if (isGuestSrc(b.source)) {   // a guest (SwipeToDrive or the finder) gives a mobile OR an email, and must have ticked the agreement
    const em = String(b.email || '').trim().toLowerCase(), ph = String(b.phone || '').trim();
    if (ph && !phone07(ph)) return 'phone';
    if (em && (!/^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/.test(em) || em.length > 120)) return 'email';
    if (!ph && !em) return 'contact';
    if (b.alert_consent !== true) return 'consent';
    return null;
  }
  if (!phoneUK(b.phone)) return 'phone';
  const email = String(b.email || '').trim().toLowerCase();
  if (!/^[^@\s]{1,64}@[^@\s]+\.[^@\s]{2,}$/.test(email) || email.length > 120) return 'email';
  return null;
}
/* a guest's answers from the SwipeToDrive start (app values, not the funnel's) and the cars they liked */
export function guestCustomer(b, now) {
  const a = (b && b.answers) || {}, at = now || new Date().toISOString();
  const fuel = uniq(arr(a.fuel).map((v) => v.toLowerCase()).filter((v) => G_FUEL.includes(v)));
  const body = arr(a.body).map((v) => v.toLowerCase()).filter((v) => G_BODY.includes(v))[0] || 'any';
  const em = String(b.email || '').trim().toLowerCase();
  const row = { name: String(b.name).trim().slice(0, 40), phone: phone07(b.phone), email: em || null,
    fuel: fuel.length ? fuel.join(',') : 'open', body, new_used: a.interest === 'new' ? 'new' : a.interest === 'used' ? 'used' : 'both',
    comms_consent_at: at, comms_consent_text: b.source === FINDER_SRC ? (b.finder ? CONSENT_FINDER_ALERT : CONSENT_FINDER_ENQ) : CONSENT_GUEST };
  if (b.source === FINDER_SRC) {   /* the finder also sends model, spec, age and mileage picks, in the profile's own columns */
    const models = uniq(arr(a.models).filter((m) => Object.values(SERIES).includes(m) || /^M\d$|^M Performance$/.test(m)));
    if (models.length) { row.models = models; row.models_must = uniq(arr(a.models_must)).filter((m) => models.includes(m)); }
    const specs = uniq(arr(a.specs).filter((k) => /^(feat|sp|trim|gearbox):[A-Za-z0-9 ]{1,30}$/.test(k)));
    if (specs.length) { row.specs = specs; row.specs_must = uniq(arr(a.specs_must)).filter((k) => specs.includes(k)); }
    const fm = uniq(arr(a.fuel_must).map((v) => v.toLowerCase()).filter((v) => G_FUEL.includes(v))); if (fm.length) row.fuel_must = fm;
    const yf = num(a.year_from, 2000, 2100); if (yf) row.year_from = yf;
  }
  if (a.pay === 'cash') { row.budget_type = 'cash'; const c = num(a.cash, 1000, 500000); if (c) row.cash_gbp = c; }
  else { row.budget_type = 'monthly'; const mo = num(a.mo, 50, 5000); if (mo) row.monthly_gbp = mo; }
  const likes = (Array.isArray(b.likes) ? b.likes : []).slice(0, 60).map((l) => ({ reg: String((l && l.reg) || '').toUpperCase().replace(/\s/g, ''), shortlisted: !!(l && l.shortlisted) }))
    .filter((l) => REG_OK.test(l.reg));
  const src = b.source === FINDER_SRC ? FINDER_SRC : GUEST_SRC;
  row.desk = { lead_source: src, body_must: (body !== 'any' && a.body_must === true) || undefined,
    enquiry: { source: src, at, first_name: row.name.split(' ')[0], actioned_at: null, likes: likes.map((l) => l.reg) } };
  /* a Finder enquiry may carry an optional part exchange (reg and rough mileage): kept on the enquiry note, desk is jsonb so no schema change */
  if (b.source === FINDER_SRC && b.px && typeof b.px === 'object') {
    const preg = String(b.px.reg || '').toUpperCase().replace(/\s/g, ''), pmi = num(String(b.px.miles == null ? '' : b.px.miles).replace(/\D/g, ''), 1, 999999);
    const px = {}; if (/^[A-Z0-9]{2,8}$/.test(preg)) px.reg = preg; if (pmi) px.miles = pmi;
    if (px.reg || px.miles) row.desk.enquiry.px = px;
  }
  /* a tracked finder search: becomes an alert_requests row (checked by match-alerts against every new arrival) */
  let alert = null;
  if (b.source === FINDER_SRC && b.finder && typeof b.finder === 'object') {
    const f = b.finder, min = [70, 80, 90].includes(Number(f.min)) ? Number(f.min) : 80;
    alert = { label: String(f.label || 'Finder search').slice(0, 40), criteria: { finder: { req: f.req || {}, min, key: String(f.key || '').slice(0, 2000) } } };
  }
  return { row, likes, alert };
}
export function toCustomer(b, now) {
  const a = (b && b.answers) || {}, at = now || new Date().toISOString();
  const models = uniq(arr(a.models).map((v) => SERIES[v]).filter(Boolean));
  const mOnly = arr(a.models).includes('M');
  const fuel = uniq(arr(a.fuel).map((v) => FUEL[v]).filter(Boolean));
  const body = uniq(arr(a.body).map((v) => BODY[v]).filter(Boolean));
  const specs = uniq(arr(a.extras).map((v) => SPEC[v]).filter(Boolean)), must = uniq(arr(a.must).map((v) => SPEC[v]).filter(Boolean)).filter((k) => specs.includes(k));
  const row = { name: String(b.name).trim().slice(0, 40), phone: phoneUK(b.phone), email: String(b.email).trim().toLowerCase(),
    models, specs, specs_must: must, colours: arr(a.colours).filter((c) => COLOURS.includes(c)),
    fuel: fuel.length ? fuel.join(',') : 'open', body: body.length === 1 ? body[0] : 'any',
    new_used: a.interest === 'new' ? 'new' : a.interest === 'used' ? 'used' : 'both',
  };
  if (b.alert_consent === true) { row.comms_consent_at = at; row.comms_consent_text = CONSENT; }
  if (a.pay === 'monthly') { row.budget_type = 'monthly'; const mo = num(a.mo, 50, 5000); if (mo) row.monthly_gbp = mo; const dep = num(a.dep, 0, 200000); if (dep != null) row.deposit_gbp = dep; }
  else if (a.pay === 'cash') { row.budget_type = 'cash'; const c = num(a.cash, 1000, 500000); if (c) row.cash_gbp = c; }
  if (MILES[a.miles]) row.annual_mileage = MILES[a.miles];
  const src = String(b.source || 'find-my-bmw').replace(/[^a-z0-9_-]/gi, '').slice(0, 30) || 'find-my-bmw';
  row.desk = { lead_source: src, when: WHEN[a.when] || undefined, m_only: mOnly || undefined,
    enquiry: { source: src, at, first_name: row.name.split(' ')[0], actioned_at: null },
    alerts: models.map((m) => ({ model: m, specs: must, new_used: row.new_used, at, source: src })) };
  return row;
}
