/* price-it-approve.mjs - auto approve for What's The Price? owners' cars (Dan, 21 December 2026:
 * "Can we build in an auto approve? It just needs to check the images aren't indecent and is a
 * car").
 *
 * Runs in the price-it-mail workflow, before the emails, so an approved owner gets their "it's
 * live" email in the same run. Each car waiting in pi/pending is checked once:
 *   - every photo: an indecency check (nsfwjs). Anything above a low bar is held for Dan.
 *   - the main photo must clearly show a car (COCO-SSD car/truck, big enough in the frame).
 *   - the other photos must look like a car, inside or out (COCO-SSD or MobileNet car labels).
 *   - no photo may have a person filling much of the frame (privacy: faces go to Dan).
 *   - the words: a known make, no swearing, no links, emails or phone numbers, sensible
 *     year, mileage and price.
 * All of it passes: the car goes live exactly as the approvals page would publish it, marked
 * auto: true, and pi/auto/<id> says so (the mail script tells Dan, with a Take down link).
 * Anything fails: it stays waiting, pi/auto/<id> holds the reasons, and Dan's usual approval
 * email says why. Never rejects anything itself.
 *
 * Off switch: pi/config/autoApprove = false (approvals page). Missing means on.
 * Limit: AUTO_MAX cars a day; past that, cars wait for Dan as before.
 * The models run on the CPU in plain JavaScript: about 15s to load, about 5s a photo.
 * DRY_RUN=1 checks and prints, changes nothing.
 */
import admin from 'firebase-admin';
import * as tf from '@tensorflow/tfjs';
import * as nsfwjs from 'nsfwjs';
import * as coco from '@tensorflow-models/coco-ssd';
import * as mobilenet from '@tensorflow-models/mobilenet';
import jpeg from 'jpeg-js';

const DRY = !!process.env.DRY_RUN;
const AUTO_MAX = 15;

/* thresholds, from a test on forecourt photos, Dan's own photo and a graphic (21 Dec) */
const NSFW_MAX = 0.15;      /* Porn + Hentai + Sexy, any photo */
const CAR_MAIN = 0.6;       /* COCO-SSD car/truck score on the main photo */
const CAR_AREA = 0.12;      /* and the share of the frame it covers */
const PERSON_AREA = 0.1;    /* a person bigger than this, in any photo, goes to Dan */
const CARISH = /car wheel|sports car|convertible|beach wagon|station wagon|minivan|cab|hack|taxi|jeep|limousine|racer|race car|pickup|grille|radiator grille|car mirror|seat belt|odometer|speedometer|disk brake|disc brake|tow truck|moving van|police van|Model T|minibus|ambulance|go-kart|amphibian|half track|crash helmet|steering|dashboard|trailer truck|recreational vehicle|golfcart|snowplow/i;

const MAKES = ['abarth', 'alfa romeo', 'alpina', 'alpine', 'aston martin', 'audi', 'bentley', 'bmw', 'byd', 'cadillac', 'caterham', 'chevrolet', 'chrysler', 'citroen', 'citroën', 'cupra', 'dacia', 'daewoo', 'daihatsu', 'dodge', 'ds', 'ferrari', 'fiat', 'ford', 'genesis', 'gmc', 'honda', 'hummer', 'hyundai', 'ineos', 'infiniti', 'isuzu', 'jaguar', 'jeep', 'kia', 'koenigsegg', 'lamborghini', 'land rover', 'range rover', 'lexus', 'lotus', 'lucid', 'maserati', 'maybach', 'mazda', 'mclaren', 'mercedes', 'mercedes-benz', 'mercedes benz', 'mg', 'mini', 'mitsubishi', 'morgan', 'nissan', 'omoda', 'pagani', 'peugeot', 'polestar', 'porsche', 'proton', 'renault', 'rivian', 'rolls-royce', 'rolls royce', 'rover', 'saab', 'seat', 'skoda', 'škoda', 'smart', 'ssangyong', 'kgm', 'subaru', 'suzuki', 'tesla', 'toyota', 'tvr', 'vauxhall', 'volkswagen', 'vw', 'volvo', 'xpeng', 'zeekr', 'leapmotor', 'gwm', 'ora', 'jaecoo', 'chery', 'lynk & co', 'lynk and co', 'opel', 'lancia', 'triumph', 'austin', 'morris', 'datsun', 'ac', 'noble', 'ariel', 'westfield', 'ginetta', 'bugatti', 'fisker', 'cupra', 'ldv', 'man'];
/* swearing and abuse: a match only sends the car to Dan, so being cautious costs nothing */
const BAD = /\b(fuck|f\*ck|fuk|shit|sh\*t|cunt|c\*nt|wank|twat|bollock|bellend|nob ?head|dick ?head|cock(?!pit)|pussy|bitch|bastard|slag|slut|whore|porn|xxx|nude|naked|nigg|n1gg|fag|retard|spastic|spaz|paki|nazi|hitler|isis|rape|kill|kys|scam|crypto|bitcoin|onlyfans|telegram|whatsapp|snapchat|dm me|discount code)/i;
const LINKY = /(https?:|www\.|\.com\b|\.co\.uk\b|\.net\b|\.org\b|\.io\b|@[a-z0-9-]+\.[a-z]|\b0\d{9,10}\b|\b07\d{3} ?\d{6}\b|\+44)/i;

function textReasons(p) {
  const why = [];
  const make = String(p.make || '').trim().toLowerCase();
  if (!MAKES.includes(make)) why.push('make "' + p.make + '" is not one I know');
  const words = [p.make, p.model, p.colour, p.spec, p.modlist, p.fuel, p.gearbox].filter(Boolean).join(' | ');
  if (BAD.test(words) || BAD.test(String(p.ig || '') + ' ' + String(p.tt || ''))) why.push('the words or handle need a look');
  if (LINKY.test(words)) why.push('the description has a link, email or phone number');
  const y = +p.year || 0, thisYear = new Date().getFullYear();
  if (y < 1960 || y > thisYear + 1) why.push('year ' + p.year + ' looks odd');
  const age = Math.max(1, thisYear - y + 0.5), mi = +p.mileage || 0;
  if (mi > 400000 || mi / age > 45000) why.push(mi.toLocaleString('en-GB') + ' miles looks odd for a ' + y);
  if (p.owner && (p.owner < 300 || p.owner > 500000)) why.push('owner price \u00a3' + Number(p.owner).toLocaleString('en-GB') + ' looks odd');
  if (p.mods && p.mods > 150000) why.push('mods spend looks odd');
  return why;
}

let models = null;
async function loadModels() {
  if (models) return models;
  await tf.setBackend('cpu');
  const [nsfw, det, mob] = await Promise.all([nsfwjs.load(), coco.load(), mobilenet.load({ version: 2, alpha: 1 })]);
  return (models = { nsfw, det, mob });
}
function decode(dataUrl) {
  const buf = Buffer.from(String(dataUrl).split(',')[1] || '', 'base64');
  const im = jpeg.decode(buf, { useTArray: true, formatAsRGBA: false, maxMemoryUsageInMB: 512 });
  let t = tf.tensor3d(im.data, [im.height, im.width, 3], 'int32');
  const s = 640 / Math.max(im.height, im.width);
  if (s < 1) { const r = tf.image.resizeBilinear(t, [Math.round(im.height * s), Math.round(im.width * s)]).toInt(); t.dispose(); t = r; }
  return t;
}
async function photoReasons(p) {
  const { nsfw, det, mob } = await loadModels();
  const why = [], keys = Object.keys(p.photos || {}).sort();
  if (!keys.length) return ['no photos'];
  for (const k of keys) {
    const label = k === '0' ? 'main photo' : 'photo ' + (+k + 1);
    let img;
    try { img = decode(p.photos[k]); } catch (e) { why.push(label + ' could not be read'); continue; }
    try {
      const [h, w] = img.shape;
      const n = await nsfw.classify(img);
      const bad = n.filter((x) => /Porn|Hentai|Sexy/.test(x.className)).reduce((a, x) => a + x.probability, 0);
      if (bad > NSFW_MAX) why.push(label + ' may not be decent (' + Math.round(bad * 100) + '%)');
      const d = await det.detect(img, 10, 0.3);
      const area = (x) => x.bbox[2] * x.bbox[3] / (w * h);
      const cars = d.filter((x) => /^(car|truck|bus)$/.test(x.class));
      const person = d.filter((x) => x.class === 'person' && x.score >= 0.5 && area(x) >= PERSON_AREA);
      if (person.length) why.push(label + ' has a person in it');
      if (k === '0') {
        if (!cars.some((x) => x.score >= CAR_MAIN && area(x) >= CAR_AREA)) why.push('main photo does not clearly show a car');
      } else if (!cars.some((x) => x.score >= 0.5)) {
        const m = await mob.classify(img, 5);
        const carish = m.filter((x) => CARISH.test(x.className)).reduce((a, x) => a + x.probability, 0);
        if (carish < 0.15) why.push(label + ' does not look like a car (' + m.slice(0, 2).map((x) => x.className.split(',')[0]).join(', ') + ')');
      }
    } finally { img.dispose(); }
  }
  return why;
}

async function main() {
  if (!process.env.FIREBASE_SA) { console.log('auto approve: no FIREBASE_SA, skipped'); return; }
  admin.initializeApp({ credential: admin.credential.cert(JSON.parse(process.env.FIREBASE_SA)), databaseURL: 'https://forecourt-1b6bc-default-rtdb.europe-west1.firebasedatabase.app' });
  const db = admin.database();
  try {
    if ((await db.ref('pi/config/autoApprove').once('value')).val() === false) { console.log('auto approve is switched off'); return; }
    const pend = (await db.ref('pi/pending').once('value')).val() || {};
    const auto = (await db.ref('pi/auto').once('value')).val() || {};
    const ids = Object.keys(pend).filter((id) => !auto[id]).sort();
    if (!ids.length) { console.log('auto approve: nothing new'); return; }
    const day = Date.now() - 864e5;
    let today = Object.values(auto).filter((a) => a && a.st === 'live' && a.ts > day).length;
    for (const id of ids) {
      const p = pend[id] || {};
      const title = [p.year, p.make, p.model].filter(Boolean).join(' ');
      let why = textReasons(p);
      if (today >= AUTO_MAX) why.push('more than ' + AUTO_MAX + ' cars approved automatically today');
      const t0 = Date.now();
      why = why.concat(await photoReasons(p).catch((e) => ['the photo check failed (' + e.message + ')']));
      console.log((why.length ? 'held ' : 'approved ') + title + ' (' + Math.round((Date.now() - t0) / 1000) + 's)' + (why.length ? ': ' + why.join('; ') : ''));
      if (DRY) continue;
      if (why.length) { await db.ref('pi/auto/' + id).set({ st: 'held', why: why.slice(0, 6).join('; ').slice(0, 400), ts: Date.now(), title: title.slice(0, 100) }); continue; }
      /* the same as approve() on price-it-admin.html */
      const key = 'c' + id;
      const photos = {}; Object.keys(p.photos || {}).sort().forEach((k) => { photos[k] = p.photos[k]; });
      const card = { make: String(p.make).slice(0, 40), model: String(p.model).slice(0, 60), year: +p.year, mileage: +p.mileage || 0, thumb: p.thumb, ts: admin.database.ServerValue.TIMESTAMP, n: Object.keys(photos).length, auto: true };
      if (p.fuel) card.fuel = String(p.fuel).slice(0, 20);
      if (p.gearbox) card.gearbox = String(p.gearbox).slice(0, 20);
      if (p.colour) card.colour = String(p.colour).slice(0, 30);
      if (p.spec) card.spec = String(p.spec).slice(0, 300);
      if (p.owner) card.owner = +p.owner;
      if (p.mods) { card.mods = +p.mods; if (p.modlist) card.modlist = String(p.modlist).slice(0, 300); }
      /* a private mods figure: rounded on the public card, exact at pi/modsx (same as the approvals page) */
      let modsx = 0;
      if (card.mods && p.modsHide) { modsx = card.mods; card.mods = Math.max(500, modsx >= 3000 ? Math.round(modsx / 1000) * 1000 : Math.round(modsx / 500) * 500); card.modsHide = true; }
      if (/^[A-Za-z0-9._]{1,30}$/.test(p.ig || '')) card.ig = p.ig;
      if (/^[A-Za-z0-9._]{2,24}$/.test(p.tt || '')) card.tt = p.tt;
      const upd = {};
      upd['cards/' + key] = card;
      upd['photos/' + key] = photos;
      upd['owner/' + key] = p.uid;
      if (modsx) upd['modsx/' + key] = modsx;
      upd['mine/' + p.uid + '/' + id] = { st: 'live', ts: Date.now(), car: key, title: title.slice(0, 100) };
      upd['pending/' + id] = null;
      upd['auto/' + id] = { st: 'live', car: key, ts: Date.now(), title: title.slice(0, 100) };
      await db.ref('pi').update(upd);
      today++;
    }
    /* forget old notes */
    const old = {}; Object.keys(auto).forEach((id) => { if (auto[id] && auto[id].ts < Date.now() - 30 * 864e5) old[id] = null; });
    if (!DRY && Object.keys(old).length) await db.ref('pi/auto').update(old);
  } finally { await admin.app().delete(); }
}
export { textReasons, photoReasons };
if (!process.env.AUTO_APPROVE_TEST) main().catch((e) => { console.log('auto approve failed:', e.message); process.exitCode = 0; });
