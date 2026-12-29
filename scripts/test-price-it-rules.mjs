/* Tests the "pi" (Price It) section of database.rules.json in the Firebase emulator.
 * Nothing touches the real database. Same setup as test-firebase-rules.mjs:
 *
 *   in a scratch folder: npm i firebase-tools @firebase/rules-unit-testing firebase
 *   copy this file there, add firebase.json:
 *     {"emulators":{"database":{"port":9000,"host":"127.0.0.1"}},"database":{"rules":"rules.json"}}
 *   RULES=/path/to/repo/database.rules.json \
 *     npx firebase emulators:exec --only database --project demo-forecourt "node test-price-it-rules.mjs"
 */
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { ref, get, set, update, serverTimestamp } from 'firebase/database';
import { readFileSync } from 'fs';

const rules = readFileSync(process.env.RULES || new URL('../database.rules.json', import.meta.url), 'utf8');
const env = await initializeTestEnvironment({ projectId: 'demo-forecourt', database: { rules, host: '127.0.0.1', port: 9000 } });
let pass = 0, fail = 0;
async function t(name, p, expect) {
  try { await (expect === 'allow' ? assertSucceeds(p) : assertFails(p)); pass++; console.log('ok   ', expect.padEnd(5), name); }
  catch (e) { fail++; console.log('FAIL ', expect.padEnd(5), name, '-', String(e.message).slice(0, 140)); }
}

const CAR = 'c-Nabcdefghijklmnopqr';     /* an approved public car */
const PEND = '-Nzyxwvutsrqponmlkji';     /* a push id */
const jpg = (n) => 'data:image/jpeg;base64,' + 'A'.repeat(n);

await env.withSecurityRulesDisabled(async (c) => {
  const db = c.database();
  await set(ref(db, 'pi/cards/' + CAR), { make: 'Ford', model: 'Fiesta ST', year: 2019, mileage: 40000, thumb: jpg(10), ts: 1, owner: 9000 });
  await set(ref(db, 'pi/owner/' + CAR), 'ownerUid');
  await set(ref(db, 'pi/pending/-Npendingpendingpend'), { uid: 'someone', ts: 1, make: 'A', model: 'B', year: 2010, mileage: 1, thumb: jpg(10), photos: { 0: jpg(10) } });
  /* starts placed in the past, to test the clock */
  await set(ref(db, 'pi/s/h100/late'), Date.now() - 40000);
  await set(ref(db, 'pi/s/' + CAR + '/late'), Date.now() - 40000);
  await set(ref(db, 'pi/s/' + CAR + '/later'), Date.now() - 70000);
  await set(ref(db, 'staff/staffUid'), true);
});

const ctx = (uid, tok) => env.authenticatedContext(uid, tok || { firebase: { sign_in_provider: 'anonymous' } }).database();
const anon = ctx('anonUid'), other = ctx('otherUid'), late = ctx('late'), later = ctx('later'), owner = ctx('ownerUid');
const nobody = env.unauthenticatedContext().database();
const dan = ctx('danUid', { email: 'daniel.cane@hedinautomotive.co.uk', email_verified: true, firebase: { sign_in_provider: 'password' } });
const danUnverified = ctx('danFake', { email: 'daniel.cane@hedinautomotive.co.uk', email_verified: false, firebase: { sign_in_provider: 'password' } });
const staff = ctx('staffUid', { email: 'x@gmail.com', email_verified: true, firebase: { sign_in_provider: 'google.com' } });

console.log('\n-- public reads');
await t('anyone reads approved cards', get(ref(nobody, 'pi/cards')), 'allow');
await t('anyone reads approved photos', get(ref(nobody, 'pi/photos')), 'allow');
await t('anyone reads the daily pin', get(ref(nobody, 'pi/daily')), 'allow');
await t('anyone reads the weekly pin', get(ref(nobody, 'pi/weekly')), 'allow');
await t('anon cannot read the queue', get(ref(anon, 'pi/pending')), 'deny');
await t('anon cannot read leads', get(ref(anon, 'pi/leads')), 'deny');
await t('anon cannot read who owns a car', get(ref(anon, 'pi/owner/' + CAR)), 'deny');
await t('owner reads that they own it', get(ref(owner, 'pi/owner/' + CAR)), 'allow');

console.log('\n-- starting the clock');
await t('signed out cannot start', set(ref(nobody, 'pi/s/h100/x'), serverTimestamp()), 'deny');
await t('anon starts a stock car', set(ref(anon, 'pi/s/h100/anonUid'), serverTimestamp()), 'allow');
await t('cannot restart the clock', set(ref(anon, 'pi/s/h100/anonUid'), serverTimestamp()), 'deny');
await t('cannot start for someone else', set(ref(anon, 'pi/s/h100/otherUid'), serverTimestamp()), 'deny');
await t('start time must be the server time', set(ref(other, 'pi/s/h100/otherUid'), Date.now() - 999999), 'deny');
await t('cannot start a public car that is not approved', set(ref(anon, 'pi/s/c-Nnotapprovedcarxxxx/anonUid'), serverTimestamp()), 'deny');
await t('starts an approved public car', set(ref(anon, 'pi/s/' + CAR + '/anonUid'), serverTimestamp()), 'allow');
await t('bad car key refused', set(ref(anon, 'pi/s/zzz/anonUid'), serverTimestamp()), 'deny');

console.log('\n-- guessing');
await t('cannot see the crowd before guessing', get(ref(other, 'pi/g/h100')), 'deny');
await t('cannot guess without starting', set(ref(other, 'pi/g/h100/otherUid'), { p: 20000, ts: serverTimestamp() }), 'deny');
await t('guess in time', set(ref(anon, 'pi/g/h100/anonUid'), { p: 20000, ts: serverTimestamp() }), 'allow');
await t('cannot guess twice', set(ref(anon, 'pi/g/h100/anonUid'), { p: 25000, ts: serverTimestamp() }), 'deny');
await t('sees the crowd after guessing', get(ref(anon, 'pi/g/h100')), 'allow');
await t('cannot guess for someone else', set(ref(anon, 'pi/g/h100/otherUid'), { p: 1, ts: serverTimestamp() }), 'deny');
await t('stock car: 40s after the start is too late', set(ref(late, 'pi/g/h100/late'), { p: 20000, ts: serverTimestamp() }), 'deny');
await t('public car: 40s is still in time (45s)', set(ref(late, 'pi/g/' + CAR + '/late'), { p: 9000, ts: serverTimestamp() }), 'allow');
await t('public car: 70s is too late even for mods', set(ref(later, 'pi/g/' + CAR + '/later'), { p: 9000, ts: serverTimestamp() }), 'deny');
await t('mods guess refused on a stock car', set(ref(other, 'pi/s/h101/otherUid'), serverTimestamp()).then(() => set(ref(other, 'pi/g/h101/otherUid'), { p: 1000, m: 500, ts: serverTimestamp() })), 'deny');
await t('mods guess accepted on a public car', set(ref(anon, 'pi/g/' + CAR + '/anonUid'), { p: 9500, m: 3000, ts: serverTimestamp() }), 'allow');
await t('silly price refused', set(ref(other, 'pi/s/h102/otherUid'), serverTimestamp()).then(() => set(ref(other, 'pi/g/h102/otherUid'), { p: 99999999, ts: serverTimestamp() })), 'deny');
await t('extra fields refused', set(ref(other, 'pi/s/h103/otherUid'), serverTimestamp()).then(() => set(ref(other, 'pi/g/h103/otherUid'), { p: 1000, ts: serverTimestamp(), name: 'x' })), 'deny');
await t('owner sees guesses on their car without guessing', get(ref(owner, 'pi/g/' + CAR)), 'allow');

console.log('\n-- uploading');
const pending = (uid, extra) => Object.assign({ uid, ts: serverTimestamp(), make: 'Ford', model: 'Focus RS', year: 2017, mileage: 52000, thumb: jpg(1000), photos: { 0: jpg(5000), 1: jpg(5000) }, owner: 21000, mods: 6000, modlist: 'Remap, coilovers', spec: 'One owner | New tyres' }, extra || {});
const upload = (db, uid, id, rec, more) => update(ref(db, 'pi'), Object.assign({ ['pending/' + id]: rec, ['last/' + uid]: serverTimestamp(), lastAny: serverTimestamp(), ['mine/' + uid + '/' + id]: { st: 'pending', ts: serverTimestamp(), title: '2017 Ford Focus RS' } }, more || {}));
await t('upload without the cool-down stamp refused', set(ref(anon, 'pi/pending/' + PEND), pending('anonUid')), 'deny');
await t('upload as someone else refused', upload(anon, 'anonUid', PEND, pending('otherUid')), 'deny');
await t('upload with a png refused', upload(anon, 'anonUid', PEND, pending('anonUid', { photos: { 0: 'data:image/png;base64,AAAA' } })), 'deny');
await t('upload with a huge photo refused', upload(anon, 'anonUid', PEND, pending('anonUid', { photos: { 0: jpg(400000) } })), 'deny');
await t('upload with five photos refused', upload(anon, 'anonUid', PEND, pending('anonUid', { photos: { 0: jpg(9), 1: jpg(9), 2: jpg(9), 3: jpg(9), 4: jpg(9) } })), 'deny');
await t('upload with an unknown field refused', upload(anon, 'anonUid', PEND, pending('anonUid', { phone: '07700900000' })), 'deny');
await t('upload claiming to be live refused', update(ref(anon, 'pi'), { ['pending/' + PEND]: pending('anonUid'), ['last/anonUid']: serverTimestamp(), lastAny: serverTimestamp(), ['mine/anonUid/' + PEND]: { st: 'live', ts: 1 } }), 'deny');
await t('upload without the site-wide stamp refused', update(ref(anon, 'pi'), { ['pending/' + PEND]: pending('anonUid'), ['last/anonUid']: serverTimestamp(), ['mine/anonUid/' + PEND]: { st: 'pending', ts: serverTimestamp() } }), 'deny');
await t('upload with a web link as the Instagram handle refused', upload(anon, 'anonUid', PEND, pending('anonUid', { ig: 'https://evil.example/x' })), 'deny');
await t('upload with spaces in the TikTok handle refused', upload(anon, 'anonUid', PEND, pending('anonUid', { tt: 'my handle' })), 'deny');
await t('upload with a 31 character Instagram handle refused', upload(anon, 'anonUid', PEND, pending('anonUid', { ig: 'a'.repeat(31) })), 'deny');
await t('upload with modsHide as text refused', upload(anon, 'anonUid', PEND, pending('anonUid', { modsHide: 'yes' })), 'deny');
await t('a proper upload with an offer request', upload(anon, 'anonUid', PEND, pending('anonUid'), { ['leads/' + PEND]: { uid: 'anonUid', ts: serverTimestamp(), name: 'Sam', phone: '07700 900000' } }), 'allow');
await t('second upload inside 10 minutes refused', upload(anon, 'anonUid', '-Nsecondsecondsecond', pending('anonUid')), 'deny');
await t('a fresh account inside 30 seconds of any upload refused (bots)', upload(other, 'otherUid', '-Nbotbotbotbotbotbotb', pending('otherUid')), 'deny');
await t('anon cannot close uploads', set(ref(anon, 'pi/config/uploads'), false), 'deny');
await t('anon cannot switch off auto approve', set(ref(anon, 'pi/config/autoApprove'), false), 'deny');
await t('Dan switches auto approve off', set(ref(dan, 'pi/config/autoApprove'), false), 'allow');
await t('auto approve switch must be true or false', set(ref(dan, 'pi/config/autoApprove'), 'yes'), 'deny');
await t('Dan reads the auto approve notes', get(ref(dan, 'pi/auto')), 'allow');
await t('Dan stores an exact private mods figure', set(ref(dan, 'pi/modsx/' + CAR), 4800), 'allow');
await t('nobody else reads private mods figures', get(ref(anon, 'pi/modsx/' + CAR)), 'deny');
await t('nobody else writes them', set(ref(anon, 'pi/modsx/' + CAR), 1), 'deny');
await t('nobody else reads them', get(ref(anon, 'pi/auto')), 'deny');
await t('not even Dan writes them (the job does)', set(ref(dan, 'pi/auto/x'), { st: 'live' }), 'deny');
await t('Dan closes uploads', set(ref(dan, 'pi/config/uploads'), false), 'allow');
await env.withSecurityRulesDisabled(async (c) => { await set(ref(c.database(), 'pi/lastAny'), Date.now() - 60000); });
await t('closed: nobody can upload', upload(other, 'otherUid', '-Nclosedclosedclosed', pending('otherUid')), 'deny');
await t('Dan opens uploads again', set(ref(dan, 'pi/config/uploads'), true), 'allow');
await t('open again, 30 seconds later: allowed, with handles and a private mods figure', upload(other, 'otherUid', '-Nopenopenopenopenop', pending('otherUid', { ig: 'some.owner_1', tt: 'some.owner_1', modsHide: true })), 'allow');
await t('a lead on its own refused', set(ref(other, 'pi/leads/-Nleadleadleadleadle'), { uid: 'otherUid', ts: serverTimestamp(), name: 'X', phone: '07700900000' }), 'deny');
await t('uploader cannot read the queue, even their own', get(ref(anon, 'pi/pending/' + PEND)), 'deny');
await t('uploader reads their own status', get(ref(anon, 'pi/mine/anonUid')), 'allow');
await t('nobody else reads it', get(ref(other, 'pi/mine/anonUid')), 'deny');
await t('uploader cannot approve themselves', set(ref(anon, 'pi/cards/c' + PEND), { make: 'Ford', model: 'Focus RS', year: 2017, mileage: 1, thumb: jpg(9), ts: 1 }), 'deny');
await t('uploader cannot delete from the queue', set(ref(anon, 'pi/pending/' + PEND), null), 'deny');

console.log('\n-- tell me when my car is live');
await t('owner leaves an email for their car', set(ref(anon, 'pi/notify/' + PEND), { email: 'me@b.co', uid: 'anonUid', ts: serverTimestamp() }), 'allow');
await t('cannot overwrite it', set(ref(anon, 'pi/notify/' + PEND), { email: 'x@b.co', uid: 'anonUid', ts: serverTimestamp() }), 'deny');
await t('someone else cannot leave one for a car that isn\'t theirs', set(ref(other, 'pi/notify/-Nanotherpushidxxxxx'), { email: 'x@b.co', uid: 'otherUid', ts: serverTimestamp() }), 'deny');
await t('cannot claim another uid', set(ref(other, 'pi/notify/' + PEND + 'x'), { email: 'x@b.co', uid: 'anonUid', ts: serverTimestamp() }), 'deny');
await t('bad email refused', set(ref(owner, 'pi/notify/-Nownerpushidxxxxxxx'), { email: 'nope', uid: 'ownerUid', ts: serverTimestamp() }), 'deny');
await t('nobody but Dan reads the emails', get(ref(other, 'pi/notify')), 'deny');
await t('not even the owner reads them back', get(ref(anon, 'pi/notify/' + PEND)), 'deny');
await t('Dan reads them', get(ref(dan, 'pi/notify')), 'allow');

console.log('\n-- reactions on people\'s cars');
await t('someone who guessed reacts', set(ref(anon, 'pi/r/' + CAR + '/anonUid'), 'b'), 'allow');
await t('and can change their mind', set(ref(anon, 'pi/r/' + CAR + '/anonUid'), 'w'), 'allow');
await t('and can take it back', set(ref(anon, 'pi/r/' + CAR + '/anonUid'), null), 'allow');
await t('anything but the five reactions is refused', set(ref(anon, 'pi/r/' + CAR + '/anonUid'), 'rude words'), 'deny');
await t('cannot react without guessing first', set(ref(other, 'pi/r/' + CAR + '/otherUid'), 'b'), 'deny');
await t('cannot react as someone else', set(ref(anon, 'pi/r/' + CAR + '/otherUid'), 'b'), 'deny');
await t('no reactions on forecourt cars', set(ref(anon, 'pi/r/h256418/anonUid'), 'b'), 'deny');
await t('signed in players see the counts', get(ref(other, 'pi/r/' + CAR)), 'allow');
await t('the whole list is not readable', get(ref(other, 'pi/r')), 'deny');
await t('signed out cannot read', get(ref(nobody, 'pi/r/' + CAR)), 'deny');

console.log('\n-- email updates');
const SUB = 'abcdefghijklmnopqrstuvwxyz012345';
await t('sign up unconfirmed', set(ref(anon, 'pi/subs/' + SUB), { email: 'a@b.co', ts: serverTimestamp(), offers: false, ok: false }), 'allow');
await t('cannot sign up already confirmed', set(ref(anon, 'pi/subs/zyxwvutsrqponmlkjihgfedcba98765'), { email: 'a@b.co', ts: serverTimestamp(), offers: false, ok: true }), 'deny');
await t('bad email refused', set(ref(anon, 'pi/subs/zyxwvutsrqponmlkjihgfedcba98765'), { email: 'nope', ts: serverTimestamp(), offers: false }), 'deny');
await t('short id refused', set(ref(anon, 'pi/subs/abc'), { email: 'a@b.co', ts: serverTimestamp(), offers: false }), 'deny');
await t('extra field refused', set(ref(anon, 'pi/subs/zyxwvutsrqponmlkjihgfedcba98765'), { email: 'a@b.co', ts: serverTimestamp(), offers: false, name: 'x' }), 'deny');
await t('nobody but Dan reads the list', get(ref(anon, 'pi/subs')), 'deny');
await t('cannot overwrite a sign up', set(ref(other, 'pi/subs/' + SUB), { email: 'evil@b.co', ts: serverTimestamp(), offers: true, ok: false }), 'deny');
await t('cannot change the email on confirm', update(ref(other, 'pi/subs/' + SUB), { ok: true, email: 'evil@b.co' }), 'deny');
await t('cannot switch offers on', update(ref(other, 'pi/subs/' + SUB), { offers: true }), 'deny');
await t('confirm link sets ok', update(ref(other, 'pi/subs/' + SUB), { ok: true }), 'allow');
await t('confirm on a missing record refused', update(ref(other, 'pi/subs/missingmissingmissingmissing'), { ok: true }), 'deny');
await t('Dan reads the list', get(ref(dan, 'pi/subs')), 'allow');
await t('unsubscribe link deletes it', set(ref(other, 'pi/subs/' + SUB), null), 'allow');
await t('sent markers are private', get(ref(anon, 'pi/mail')), 'deny');

console.log('\n-- Dan');
await t('Dan reads the queue', get(ref(dan, 'pi/pending')), 'allow');
await t('an unverified address claiming to be Dan cannot', get(ref(danUnverified, 'pi/pending')), 'deny');
await t('staff list member reads the queue', get(ref(staff, 'pi/pending')), 'allow');
await t('Dan reads leads', get(ref(dan, 'pi/leads')), 'allow');
await t('Dan approves (cards, photos, owner, status, queue cleared)', update(ref(dan, 'pi'), {
  ['cards/c' + PEND]: { make: 'Ford', model: 'Focus RS', year: 2017, mileage: 52000, thumb: jpg(1000), ts: serverTimestamp(), owner: 21000, mods: 6000 },
  ['photos/c' + PEND]: { 0: jpg(5000) },
  ['owner/c' + PEND]: 'anonUid',
  ['mine/anonUid/' + PEND]: { st: 'live', ts: Date.now(), car: 'c' + PEND, title: '2017 Ford Focus RS' },
  ['pending/' + PEND]: null
}), 'allow');
await t('Dan pins today\'s car', set(ref(dan, 'pi/daily/2026-12-20'), { id: 'h256418', ts: serverTimestamp() }), 'allow');
await t('a pin must be a stock car', set(ref(dan, 'pi/daily/2026-12-21'), { id: CAR, ts: serverTimestamp() }), 'deny');
await t('anon cannot pin today\'s car', set(ref(anon, 'pi/daily/2026-12-22'), { id: 'h256418', ts: serverTimestamp() }), 'deny');
await t('Dan pins the pick of the week', set(ref(dan, 'pi/weekly/2026-W52'), { id: 'h256418', ts: serverTimestamp(), note: 'Go on then' }), 'allow');
await t('anon cannot pin the pick of the week', set(ref(anon, 'pi/weekly/2026-W52'), { id: 'h1', ts: serverTimestamp() }), 'deny');
/* "Report this car" (24 Dec 2026, Google Play user-content policy) */
{
  const R = 'pi/reports/' + CAR;
  await t('report: a player reports a car', set(ref(anon, R + '/anonUid'), { why: 'photo', ts: serverTimestamp() }), 'allow');
  await t('report: once per player per car', set(ref(anon, R + '/anonUid'), { why: 'spam', ts: serverTimestamp() }), 'deny');
  await t('report: with a short note', set(ref(other, R + '/otherUid'), { why: 'other', note: 'Not a real car', ts: serverTimestamp() }), 'allow');
  await t('report: cannot report as somebody else', set(ref(late, R + '/someoneElse'), { why: 'photo', ts: serverTimestamp() }), 'deny');
  await t('report: unknown reason refused', set(ref(late, R + '/late'), { why: 'boring', ts: serverTimestamp() }), 'deny');
  await t('report: a car that is not live refused', set(ref(late, 'pi/reports/c-Nnotarealcarxxxxxx/late'), { why: 'photo', ts: serverTimestamp() }), 'deny');
  await t('report: signed-out visitors cannot report', set(ref(nobody, R + '/x'), { why: 'photo', ts: 1 }), 'deny');
  await t('report: players cannot read reports', get(ref(anon, R)), 'deny');
  await t('report: Dan reads reports', get(ref(dan, 'pi/reports')), 'allow');
  await t('report: Dan clears a report', set(ref(dan, R), null), 'allow');
}

await t('Dan takes a car down', update(ref(dan, 'pi'), { ['cards/' + CAR]: null, ['photos/' + CAR]: null }), 'allow');
await t('Dan deletes a lead', set(ref(dan, 'pi/leads/' + PEND), null), 'allow');

/* ---- Live rooms (pi/live): a big screen hosts, up to 15 phones join (Dan, 22 Dec) ---- */
{
  const host = ctx('hostUid'), p1 = ctx('p1Uid'), p2 = ctx('p2Uid'), thief = ctx('thiefUid');
  const L = 'pi/live/ABCD';
  await t('live: anyone signed in opens a room', set(ref(host, L), { host: 'hostUid', ts: serverTimestamp(), state: { phase: 'lobby', r: 0 } }), 'allow');
  await t('live: a room code with an I or O refused', set(ref(host, 'pi/live/ABIO'), { host: 'hostUid', ts: serverTimestamp(), state: { phase: 'lobby', r: 0 } }), 'deny');
  await t('live: someone else cannot take a fresh room', set(ref(thief, L), { host: 'thiefUid', ts: serverTimestamp(), state: { phase: 'lobby', r: 0 } }), 'deny');
  await t('live: nobody signed out opens a room', set(ref(nobody, 'pi/live/WXYZ'), { host: 'x', ts: serverTimestamp(), state: { phase: 'lobby', r: 0 } }), 'deny');
  await t('live: anyone reads a room', get(ref(nobody, L)), 'allow');
  await t('live: a player joins', set(ref(p1, L + '/players/p1Uid'), { name: 'Sam', ts: serverTimestamp() }), 'allow');
  await t('live: a second player joins', set(ref(p2, L + '/players/p2Uid'), { name: 'Alex', ts: serverTimestamp() }), 'allow');
  await t('live: a 17 letter name refused', set(ref(p2, L + '/players/p2Uid'), { name: 'A'.repeat(17), ts: serverTimestamp() }), 'deny');
  await t('live: cannot join as someone else', set(ref(p1, L + '/players/p2Uid'), { name: 'Fake', ts: serverTimestamp() }), 'deny');
  await t('live: cannot join a room that does not exist', set(ref(p1, 'pi/live/QQQQ/players/p1Uid'), { name: 'Sam', ts: serverTimestamp() }), 'deny');
  await t('live: a player cannot change the game', update(ref(p1, L + '/state'), { phase: 'end' }), 'deny');
  await t('live: a player cannot give themselves points', set(ref(p1, L + '/scores/p1Uid'), 99999), 'deny');
  await t('live: answer refused in the lobby', set(ref(p1, L + '/answers/r1/p1Uid'), { p: 'a', t: serverTimestamp() }), 'deny');
  await t('live: host starts round 1', update(ref(host, L), { state: { phase: 'q', r: 1, of: 10, secs: 20, endsAt: Date.now() + 20000 }, 'rounds/r1': { a: { t: '2021 BMW X5', sub: '30,000 miles', img: 'https://x/a.jpg' }, b: { t: '2019 BMW M2', img: 'https://x/b.jpg' } } }), 'allow');
  await t('live: a player answers', set(ref(p1, L + '/answers/r1/p1Uid'), { p: 'a', t: serverTimestamp() }), 'allow');
  await t('live: cannot change the answer', set(ref(p1, L + '/answers/r1/p1Uid'), { p: 'b', t: serverTimestamp() }), 'deny');
  await t('live: cannot answer a different round', set(ref(p2, L + '/answers/r2/p2Uid'), { p: 'a', t: serverTimestamp() }), 'deny');
  await t('live: cannot answer for someone else', set(ref(p1, L + '/answers/r1/p2Uid'), { p: 'a', t: serverTimestamp() }), 'deny');
  await t('live: answer must be a, b, h or l', set(ref(p2, L + '/answers/r1/p2Uid'), { p: 'x', t: serverTimestamp() }), 'deny');
  await t('live: answer must be a or b (old name)', set(ref(p2, L + '/answers/r1/p2Uid'), { p: 'c', t: serverTimestamp() }), 'deny');
  await t('live: someone who has not joined cannot answer', set(ref(thief, L + '/answers/r1/thiefUid'), { p: 'a', t: serverTimestamp() }), 'deny');
  await update(ref(host, L + '/state'), { endsAt: Date.now() - 5000 });
  await t('live: answer refused after the clock', set(ref(p2, L + '/answers/r1/p2Uid'), { p: 'b', t: serverTimestamp() }), 'deny');
  await t('live: host reveals with prices and scores', update(ref(host, L), { 'state/phase': 'reveal', 'rounds/r1/a/p': 41995, 'rounds/r1/b/p': 38500, 'scores/p1Uid': 940, 'last/p1Uid': 940, 'rounds/r1/f': 'p1Uid', 'rounds/r1/ft': 2300 }), 'allow');
  await t('live: host starts a type-the-price round', update(ref(host, L), { state: { phase: 'q', r: 2, of: 10, secs: 30, endsAt: Date.now() + 30000 }, 'rounds/r2': { k: 'price', a: { t: '2020 BMW 330e', img: 'https://x/c.jpg' } } }), 'allow');
  await t('live: a typed price answer', set(ref(p1, L + '/answers/r2/p1Uid'), { v: 27500, t: serverTimestamp() }), 'allow');
  await t('live: a silly typed price refused', set(ref(p1, L + '/answers/r2/p1Uid'), { v: -5, t: serverTimestamp() }), 'deny');
  await t('live: host starts a higher or lower round', update(ref(host, L), { state: { phase: 'q', r: 3, of: 10, secs: 20, endsAt: Date.now() + 20000 }, 'rounds/r3': { k: 'hilo', ask: 30000, a: { t: '2018 BMW M3', img: 'https://x/d.jpg' } } }), 'allow');
  await t('live: a higher answer', set(ref(p1, L + '/answers/r3/p1Uid'), { p: 'h', t: serverTimestamp() }), 'allow');
  await t('live: host starts a trivia round', update(ref(host, L), { state: { phase: 'q', r: 4, of: 10, secs: 20, endsAt: Date.now() + 20000 }, 'rounds/r4': { k: 'quiz', q: 'Which came first?', img: 'https://commons.wikimedia.org/wiki/Special:FilePath/x.jpg?width=1280', a: { t: 'Ford' }, b: { t: 'Cadillac' } } }), 'allow');
  await t('live: a trivia answer', set(ref(p1, L + '/answers/r4/p1Uid'), { p: 'b', t: serverTimestamp() }), 'allow');
  await t('live: host reveals the trivia answer', update(ref(host, L), { 'state/phase': 'reveal', 'rounds/r4/ans': 'b', 'rounds/r4/fact': 'Cadillac, 1902.' }), 'allow');
  await t('live: trivia answer must be a or b', update(ref(host, L), { 'rounds/r4/ans': 'c' }), 'deny');
  await t('live: host starts a tap bonus round', update(ref(host, L), { state: { phase: 'q', r: 5, of: 11, secs: 13, endsAt: Date.now() + 13000 }, 'rounds/r5': { k: 'tap' } }), 'allow');
  await t('live: a tap count sent at the end', set(ref(p1, L + '/answers/r5/p1Uid'), { v: 64, t: serverTimestamp() }), 'allow');
  await t('live: host reveals the tap totals and top tapper', update(ref(host, L), { 'state/phase': 'reveal', 'scores/p1Uid': 1680, 'last/p1Uid': 740, 'rounds/r5/f': 'p1Uid', 'rounds/r5/ft': 64 }), 'allow');
  /* put them in order (25 Dec 2026): four cars a-d, the phone sends its order and how many tries */
  await t('live: host starts a put-in-order round', update(ref(host, L), { state: { phase: 'q', r: 6, of: 11, secs: 40, endsAt: Date.now() + 40000 }, 'rounds/r6': { k: 'order', h: 'x1y2z3:aa.bb.cc.dd', a: { t: 'A', img: 'https://x/a.jpg' }, b: { t: 'B' }, c: { t: 'C' }, d: { t: 'D' } } }), 'allow');
  await t('live: a fifth car refused', update(ref(host, L), { 'rounds/r6/e': { t: 'E' } }), 'deny');
  await t('live: an order answer', set(ref(p1, L + '/answers/r6/p1Uid'), { o: 'cadb', n: 2, t: serverTimestamp() }), 'allow');
  await t('live: an order with a car twice refused', set(ref(p2, L + '/answers/r6/p2Uid'), { o: 'aabc', n: 1, t: serverTimestamp() }), 'deny');
  await t('live: an order with 4 tries refused', set(ref(p2, L + '/answers/r6/p2Uid'), { o: 'abcd', n: 4, t: serverTimestamp() }), 'deny');
  await t('live: host reveals the order prices', update(ref(host, L), { 'state/phase': 'reveal', 'rounds/r6/a/p': 20000, 'rounds/r6/b/p': 31000, 'rounds/r6/c/p': 12000, 'rounds/r6/d/p': 45000 }), 'allow');
  await t('live: an unknown round type refused', update(ref(host, L), { 'rounds/r7': { k: 'dance' } }), 'deny');
  /* the party race (Dan, 28 Dec): phones steer through pi/livesteer, the big screen answers through pi/livefeed */
  const ST = 'pi/livesteer/ABCD', FD = 'pi/livefeed/ABCD';
  await t('race: a player picks a colour when joining', set(ref(p1, L + '/players/p1Uid'), { name: 'Sam', ts: serverTimestamp(), c: 3 }), 'allow');
  await t('race: colour 15 refused', set(ref(p2, L + '/players/p2Uid'), { name: 'Alex', ts: serverTimestamp(), c: 15 }), 'deny');
  await t('race: a fractional colour refused', set(ref(p2, L + '/players/p2Uid'), { name: 'Alex', ts: serverTimestamp(), c: 1.5 }), 'deny');
  await t('race: a text colour refused', set(ref(p2, L + '/players/p2Uid'), { name: 'Alex', ts: serverTimestamp(), c: 'red' }), 'deny');
  await t('race: host starts the race round', update(ref(host, L), { state: { phase: 'q', r: 7, of: 12, secs: 60, endsAt: Date.now() + 66000 }, 'rounds/r7': { k: 'race' } }), 'allow');
  await t('race: a race round with extra data refused', update(ref(host, L), { 'rounds/r7/grid': 'x' }), 'deny');
  await t('race: a player steers', set(ref(p1, ST + '/p1Uid'), { s: -0.42, i: 0, b: 0 }), 'allow');
  await t('race: steering again (updates are fine)', set(ref(p1, ST + '/p1Uid'), { s: 0.9, i: 1, b: 1 }), 'allow');
  await t('race: steering past full lock refused', set(ref(p1, ST + '/p1Uid'), { s: 1.5, i: 1, b: 1 }), 'deny');
  await t('race: steering with junk refused', set(ref(p1, ST + '/p1Uid'), { s: 0, x: 'hello' }), 'deny');
  await t('race: steering needs s', set(ref(p1, ST + '/p1Uid'), { i: 2 }), 'deny');
  await t('race: cannot steer someone else', set(ref(p1, ST + '/p2Uid'), { s: 1 }), 'deny');
  await t('race: someone not in the room cannot steer', set(ref(thief, ST + '/thiefUid'), { s: 1 }), 'deny');
  await t('race: cannot steer in a room that does not exist', set(ref(p1, 'pi/livesteer/QQQQ/p1Uid'), { s: 1 }), 'deny');
  await t('race: the host reads the steering', get(ref(host, ST)), 'allow');
  await t('race: players cannot read everyone\'s steering', get(ref(p1, ST)), 'deny');
  await t('race: signed out cannot read steering', get(ref(nobody, ST)), 'deny');
  await t('race: host sends a player their position and item', set(ref(host, FD + '/p1Uid'), { p: 2, n: 9, it: 'snowball', bo: 1, bz: 60, c: 3 }), 'allow');
  await t('race: a feed colour of 15 refused', set(ref(host, FD + '/p1Uid'), { p: 2, n: 9, c: 15 }), 'deny');
  await t('race: a feed with junk refused', set(ref(host, FD + '/p1Uid'), { p: 2, n: 9, x: 1 }), 'deny');
  await t('race: a position of 16 refused', set(ref(host, FD + '/p1Uid'), { p: 16, n: 15 }), 'deny');
  await t('race: a player cannot write their own feed', set(ref(p1, FD + '/p1Uid'), { p: 1, n: 9 }), 'deny');
  await t('race: a player reads their own feed', get(ref(p1, FD + '/p1Uid')), 'allow');
  await t('race: a player cannot read someone else\'s feed', get(ref(p2, FD + '/p1Uid')), 'deny');
  await t('race: someone else cannot write the feed', set(ref(thief, FD + '/p1Uid'), { p: 1, n: 2 }), 'deny');
  await t('race: host reveals the race with points', update(ref(host, L), { 'state/phase': 'reveal', 'scores/p1Uid': 2780, 'last/p1Uid': 1100, 'rounds/r7/f': 'p1Uid' }), 'allow');
  await t('race: a player cannot wipe everyone\'s steering', set(ref(p1, ST), null), 'deny');
  await t('race: host clears the steering', set(ref(host, ST), null), 'allow');
  await t('race: host cannot fill the steering with junk', set(ref(host, ST), { junk: 1 }), 'deny');
  await t('race: host clears the feed', set(ref(host, FD), null), 'allow');
  await t('live: host removes a player', set(ref(host, L + '/players/p2Uid'), null), 'allow');
  await t('live: a player leaves', set(ref(p1, L + '/players/p1Uid'), null), 'allow');
  await t('live: host closes the room', set(ref(host, L), null), 'allow');
}

console.log(`\n${pass} passed, ${fail} failed`);
await env.cleanup();
process.exit(fail ? 1 : 0);
