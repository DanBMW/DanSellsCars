#!/usr/bin/env node
/* Add Patryk Sygiet to the live team and swap him onto two upcoming lockup
 * nights. Default is dry: it prints the writes and writes nothing.
 *
 * Does not send email, does not push the repo, does not publish Firebase
 * rules. After the site push, rules still need publishing separately
 * (database.rules.json exec pattern now includes ps) so deals on the
 * £15,000 challenge can be saved against him.
 *
 * Usage:
 *   node apply-firebase.js
 *   node apply-firebase.js --apply --i-have-dans-yes
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const PROJECT = 'forecourt-1b6bc';
const OUT_DIR = '/workspace/patryk-onboarding';
const PRIVATE_DIR = '/tmp/patryk-apply';

const PERSON = {
  active: true,
  email: 'patryk.sygiet1@hedinautomotive.co.uk',
  fullName: 'Patryk Sygiet',
  name: 'Patryk',
  off: 'thu',
  coverFrom: '2026-12-07',
  order: 9
};

/* Next nights after today (Tue 1 Dec) that he can do, one a week, never
 * Thursday, never back to back. Clive had the most upcoming nights, so he
 * comes off Wednesday 2 December and Friday 11 December. Tonight (Dan and
 * Karis) is left alone. */
const WEEK_SWAPS = [
  { path: '/lockup/weeks/2026-W49/days/wed', date: '2026-12-02', dow: 'wed', before: ['clive', 'carl'], after: ['patryk', 'carl'], out: 'clive', note: 'Wednesday 2 December: Patryk in, Clive off' },
  { path: '/lockup/weeks/2026-W50/days/fri', date: '2026-12-11', dow: 'fri', before: ['clive', 'dan'], after: ['patryk', 'dan'], out: 'clive', note: 'Friday 11 December: Patryk in, Clive off' }
];

function rtdbGet(p, dest) {
  const r = spawnSync('firebase', [
    'database:get', p, '--project', PROJECT, '--pretty', '-o', dest, '--non-interactive'
  ], { encoding: 'utf8' });
  if (r.status !== 0) throw new Error('firebase get ' + p + ' failed: ' + (r.stderr || r.stdout || r.status));
  const raw = fs.readFileSync(dest, 'utf8');
  return raw.trim() === 'null' ? null : JSON.parse(raw);
}

function rtdbSet(p, obj) {
  const tmp = path.join(PRIVATE_DIR, 'set-' + Date.now() + '-' + Math.random().toString(16).slice(2) + '.json');
  fs.writeFileSync(tmp, JSON.stringify(obj), { mode: 0o600 });
  const r = spawnSync('firebase', [
    'database:set', p, tmp, '--project', PROJECT, '--force', '--non-interactive'
  ], { encoding: 'utf8' });
  fs.unlinkSync(tmp);
  if (r.status !== 0) throw new Error('firebase set ' + p + ' failed: ' + (r.stderr || r.stdout || r.status));
}

function samePair(a, b) {
  return JSON.stringify([].concat(a || []).slice().sort()) === JSON.stringify([].concat(b || []).slice().sort());
}

function plan() {
  return {
    personPath: '/lockup/config/team/patryk',
    person: PERSON,
    weekSwaps: WEEK_SWAPS,
    notWritten: [
      'Secret Santa (draw already done; he is not added)',
      'shifts/links (created when he signs in)',
      'lockup/reception (days from 2 Dec are not stored yet; coverFrom 7 Dec keeps him off this week automatically)',
      'database rules publish (ps must be published so profit challenge deals can be saved for him)'
    ]
  };
}

function main() {
  const args = new Set(process.argv.slice(2));
  const doApply = args.has('--apply');
  if (doApply && !args.has('--i-have-dans-yes')) {
    console.error('Refusing to write live Firebase: pass --apply --i-have-dans-yes only after Dan has said yes.');
    process.exit(2);
  }
  const p = plan();
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, 'proposed-firebase-writes.json'), JSON.stringify(p, null, 2));
  console.log('Add /lockup/config/team/patryk');
  console.log(JSON.stringify(PERSON, null, 2));
  WEEK_SWAPS.forEach(s => {
    console.log(s.note);
    console.log('  ' + s.path + ': ' + s.before.join(', ') + ' -> ' + s.after.join(', '));
  });
  if (!doApply) {
    console.log('Dry run only. Nothing written to Firebase.');
    return;
  }
  fs.mkdirSync(PRIVATE_DIR, { recursive: true, mode: 0o700 });
  const existing = rtdbGet('/lockup/config/team/patryk', path.join(PRIVATE_DIR, 'existing-person.json'));
  if (existing && existing.email && existing.email !== PERSON.email) {
    console.error('Refusing: lockup/config/team/patryk already exists with a different email.');
    process.exit(3);
  }
  rtdbSet('/lockup/config/team/patryk', PERSON);
  console.log('Wrote /lockup/config/team/patryk');
  for (const s of WEEK_SWAPS) {
    const cur = rtdbGet(s.path, path.join(PRIVATE_DIR, 'week-' + s.date + '.json'));
    const curIds = Array.isArray(cur) ? cur : (cur ? Object.keys(cur).sort().map(k => cur[k]) : []);
    if (samePair(curIds, s.after)) {
      console.log('Already updated: ' + s.path);
      continue;
    }
    if (!samePair(curIds, s.before)) {
      console.error('Refusing ' + s.path + ': live pair is ' + JSON.stringify(curIds) + ', expected ' + JSON.stringify(s.before) + '. Someone may have changed the rota.');
      process.exit(4);
    }
    rtdbSet(s.path, s.after);
    console.log('Wrote ' + s.path);
  }
  console.log('Live team and lockup nights updated. Publish database.rules.json separately so the profit challenge accepts exec id ps.');
}

if (require.main === module) main();
module.exports = { PERSON, WEEK_SWAPS, plan };
