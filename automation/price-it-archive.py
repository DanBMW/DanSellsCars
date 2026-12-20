"""Every car that has been on the forecourt, kept for Price It (Dan, 19 December 2026:
"don't lose the cars when they sell, keep them in the game").

The stock files only hold what is for sale today, and sold-archive.json keeps a sold car for
30 days. The game wants every car for ever: a shared link to a car that has since sold must still
open, and sold cars stay in the rotation with the price they were advertised at.

Writes automation/price-it-cars.json:

    {"updated": "...", "cars": {"<listing id>": {model, brand, year, mileage, fuel, gearbox, colour,
      power, body, price, image, images[uuid], bits[], spec, site, url, reg,
      first_seen, last_seen, sold: "YYYY-MM-DD" | null, dead?: true}}}

Run by daily-refresh.py after stock-images.py. Rules it keeps:
  - The twenty starter cars for "Cars to price" (Dan, 19 December: "maybe do 20 to start with")
    are chosen here, once, on the first run of each ISO week, and saved as
    weeks["2026-W51"] = [ids]: the cheapest car at Ruxley, the four oldest, eight of the wildest
    M cars (one of each model, by power) and seven of the most highly specified. The most powerful M car is the automatic pick of the week (weekly_pick), left
    out of the ten. price-it-stock.js reads both rather than working them out again.
  - Only sold cars that were in a week's twenty (or a pick of the week) are kept (Dan, 19 December:
    "not if they are played but if they are chosen in the weekly 10 cars", now twenty). Any other sold car
    is dropped.
  - A car missing from today's lists is marked sold only when the lists look whole (at least 60%
    of yesterday's live count): a broken feed must not sell the whole forecourt.
  - A car that comes back is live again (sold cleared).
  - Photographs are a lease (see CLAUDE.md, stock-images.py): once a week each sold car's photos
    are asked for, dead ones are dropped, and a car with none left is marked dead and left out
    of the game.
Exit: 0 ok, 3 lists looked broken (file left as it was), 1 error.
"""
import json, os, re, sys, urllib.request
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'price-it-cars.json')
SNAP = os.path.join(HERE, 'hedin-stock-snapshot.json')
GROUP = os.path.join(HERE, 'hedin-group-stock.json')
DETAILS = os.path.join(HERE, 'car-details.json')
CDN = 'https://cdne-cdn-prod-polaris-prod.azureedge.net/vehicles/'
UA = 'Mozilla/5.0 (compatible; dan-sells-stock/1.0)'
MIN_SHARE = 0.6
MAX_IMAGES = 6
WEEK_SIZE = 20
MONDAY_EXTRA = 3
MIN_PHOTOS = 5
# keep in step with isMCar in price-it-stock.js
M_CAR = re.compile(r'(^|\s)(XM|M[2-8]|M\d{2,3}[ide]?|X[3-7]\s?M\d{0,2}[ide]?)(\s|$)', re.I)
M_CAR_I = re.compile(r'(^|\s)i[4-7]\s+M\d{2}', re.I)

# keep in step with HIGHLIGHTS in price-it-stock.js
HIGHLIGHTS = [
    (r'harman|bowers|b&w|surround sound', 'Premium sound'),
    (r'panoram|sky lounge|sunroof|glass roof', 'Panoramic roof'),
    (r'head.?up', 'Head-up display'),
    (r'm sport pro', 'M Sport Pro'),
    (r'carbon', 'Carbon pack'),
    (r'laser|adaptive (led|matrix)|iconic glow', 'Adaptive LED lights'),
    (r'driving assistant professional', 'Driving Assistant Pro'),
    (r'parking assistant plus|360|surround view|reversing assist camera', 'Parking cameras'),
    (r'heated (front )?seats|seat heating', 'Heated seats'),
    (r'ventilated|active seat', 'Ventilated seats'),
    (r'comfort access|keyless', 'Comfort Access'),
    (r'adaptive m suspension|adaptive suspension|air suspension', 'Adaptive suspension'),
    (r'm sport brakes|m compound brakes|carbon ceramic', 'M brakes'),
    (r'tow ?bar|towbar|trailer tow', 'Tow bar'),
    (r'merino|vernasca|dakota|leather', 'Leather'),
    (r'live cockpit professional|curved display', 'Pro navigation'),
    (r'wireless charg', 'Wireless charging'),
]


def load(path, default):
    try:
        with open(path, encoding='utf-8') as f:
            return json.load(f)
    except (OSError, ValueError):
        return default


def tidy(s):
    return re.sub(r'\s+', ' ', str(s or '').replace('\u00c2', '').replace('\u00a0', ' ')).strip()


def num(s):
    d = re.sub(r'[^\d]', '', tidy(s))
    return int(d) if d else 0


def bits(det):
    eq = det.get('equipment') or []
    out = []
    for rx, label in HIGHLIGHTS:
        if len(out) >= 6:
            break
        if label not in out and any(re.search(rx, l, re.I) for l in eq):
            out.append(label)
    return out


def alive(url):
    try:
        req = urllib.request.Request(url, method='HEAD', headers={'User-Agent': UA})
        with urllib.request.urlopen(req, timeout=20) as r:
            return r.status == 200
    except Exception:
        return False


def is_m(model):
    t = re.sub(r'^BMW\s+', '', model or '', flags=re.I)
    return bool(M_CAR.search(t) or M_CAR_I.search(model or ''))


def iso_week(d):
    y, w, _ = d.isocalendar()
    return '%d-W%02d' % (y, w)


def choose_week(cars):
    """The automatic pick of the week and the week's starters, from cars for sale with photos."""
    # cars still "in preparation" have only Hedin's 4 bannered photos; a full gallery has 6
    ok = [(cid, c) for cid, c in cars.items() if not c.get('sold') and not c.get('dead') and len(c.get('images') or []) >= MIN_PHOTOS]
    def uniq(lst):
        seen, out = set(), []
        for cid, c in lst:
            k = re.sub(r'[^a-z0-9]', '', c['model'].lower())
            if k not in seen:
                seen.add(k)
                out.append((cid, c))
        return out
    m = uniq(sorted([x for x in ok if is_m(x[1]['model'])], key=lambda x: (-x[1].get('hp', 0), -x[1]['price'])))
    spec = uniq(sorted([x for x in ok if not is_m(x[1]['model']) and x[1].get('spec')], key=lambda x: (-x[1]['spec'], -x[1]['price'])))
    pick = (m or spec or [(None, None)])[0][0]
    chosen = []
    def add(cid):
        if cid and cid != pick and cid not in chosen and len(chosen) < WEEK_SIZE:
            chosen.append(cid)
            return True
        return False
    rux = sorted([x for x in ok if x[1].get('site') == 'ruxley'], key=lambda x: x[1]['price'])
    if rux:
        add(rux[0][0])
    n = 0
    for cid, _ in sorted(ok, key=lambda x: (x[1].get('year') or 9999, x[1]['price'])):
        if n < 4 and add(cid):
            n += 1
    n = 0
    for cid, _ in m:
        if n < 8 and add(cid):
            n += 1
    n = 0
    for cid, _ in spec:
        if n < 7 and add(cid):
            n += 1
    for cid, _ in ok:
        add(cid)
    return pick, chosen


def model_key(m):
    """'BMW XM 3.0 50e 25.7kWh Auto xDrive Euro 6 (s/s) 5dr' and 'BMW XM 50e' are the same car:
    drop the brand, engine sizes, battery sizes and the boilerplate, keep the first two words."""
    t = (m or '').lower().replace('bmw', ' ')
    t = re.sub(r'\([^)]*\)|\b\d+\.\d+(kwh)?\b|\b\d+dr\b|\beuro \d\b', ' ', t)
    t = re.sub(r'\b(auto|dct|mht|steptronic|hybrid|s/s)\b', ' ', t)
    words = re.findall(r'[a-z0-9]+', t)
    if len(words) >= 2 and re.fullmatch(r'\d{3}', words[0]) and words[1].startswith(words[0]):
        words = words[1:]   # '218 218i' -> '218i'
    if words and re.fullmatch(r'[a-z]*\d+[a-z]?i', words[0]):
        words[0] = words[0][:-1]   # 'm135i' and 'm135' are the same car
    return ' '.join(words[:2])


def extra_car(cars, used, n, week_ids=None):
    seen = {model_key(cars[c]['model']) for c in (used if week_ids is None else week_ids) if c in cars}
    ok = [(cid, c) for cid, c in cars.items() if cid not in used and model_key(c['model']) not in seen
          and not c.get('sold') and not c.get('dead') and len(c.get('images') or []) >= MIN_PHOTOS]
    if not ok:
        return None
    kind = n % 3
    if kind == 0:
        pool = sorted([x for x in ok if is_m(x[1]['model'])], key=lambda x: (-x[1].get('hp', 0), -x[1]['price']))
    elif kind == 1:
        pool = sorted([x for x in ok if not is_m(x[1]['model']) and x[1].get('spec')], key=lambda x: (-x[1]['spec'], -x[1]['price']))
    else:
        pool = sorted(ok, key=lambda x: (x[1].get('year') or 9999, x[1]['price']))
    return (pool or ok)[0][0]


CARDS = os.path.join(os.path.dirname(HERE), 'price-it-cards')


def cards(cars, weeks, picks, week):
    order = sorted(weeks)
    keep = set()
    for w in order[-2:]:
        keep |= set(weeks[w]) | ({picks.get(w)} if picks.get(w) else set())
    keep = {k for k in keep if k in cars and not cars[k].get('dead')}
    os.makedirs(CARDS, exist_ok=True)
    made = 0
    for cid in keep:
        path = os.path.join(CARDS, cid + '.jpg')
        if not os.path.exists(path):
            rec = cars[cid]
            url = rec.get('image') if (rec.get('image') or '').endswith('-preview.jpg') else (CDN + rec['images'][0] + '-preview.jpg' if rec.get('images') else None)
            try:
                data = urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'}), timeout=30).read() if url else b''
                if data[:2] == b'\xff\xd8' and len(data) < 400000:
                    open(path, 'wb').write(data)
                    made += 1
            except Exception as e:
                print('card failed for %s: %s' % (cid, e))
        rec_ok = os.path.exists(path)
        cars[cid]['card'] = True if rec_ok else None
        if not rec_ok:
            cars[cid].pop('card', None)
    for cid, rec in cars.items():
        if cid not in keep:
            rec.pop('card', None)
    for f in os.listdir(CARDS):
        if f.endswith('.jpg') and f[:-4] not in keep:
            os.remove(os.path.join(CARDS, f))
    return made


def main():
    today = os.environ.get('PRICE_IT_TODAY') or datetime.now(ZoneInfo('Europe/London')).date().isoformat()   # override for testing only
    arch = load(OUT, {'updated': '', 'cars': {}})
    cars = arch.setdefault('cars', {})
    details = load(DETAILS, {})
    rux, group = load(SNAP, []), load(GROUP, [])
    live = {}
    for site, lst in (('ruxley', rux), ('group', group)):
        for c in lst or []:
            cid, price = str(c.get('id') or ''), num(c.get('price'))
            if not cid or price < 1000 or not c.get('image') or cid in live:
                continue
            live[cid] = (site, c)

    prev_live = sum(1 for v in cars.values() if not v.get('sold'))
    if prev_live and len(live) < prev_live * MIN_SHARE:
        print('refused: %d live cars against %d yesterday, the lists look broken' % (len(live), prev_live))
        return 3

    for cid, (site, c) in live.items():
        det = details.get(cid) or {}
        old = cars.get(cid) or {}
        rec = {
            'model': tidy(c.get('model')), 'brand': tidy(c.get('brand')) or 'BMW', 'year': num(c.get('year')),
            'mileage': num(c.get('mileage')), 'fuel': tidy(c.get('fuel')), 'gearbox': tidy(c.get('gearbox')),
            'colour': tidy(c.get('colour')), 'power': tidy(c.get('power')), 'body': tidy(c.get('body')),
            'price': num(c.get('price')), 'image': c.get('image'),
            'images': (det.get('images') or old.get('images') or [])[:MAX_IMAGES],
            'bits': bits(det) if det else old.get('bits', []), 'spec': len(det.get('equipment') or []) or old.get('spec', 0),
            'hp': det.get('power_hp') or num(c.get('power')) or old.get('hp', 0),
            'site': site, 'url': c.get('url') or old.get('url', ''), 'reg': tidy(c.get('reg')).upper(),
            'first_seen': old.get('first_seen') or today, 'last_seen': today, 'sold': None,
        }
        cars[cid] = rec

    newly = 0
    for cid, rec in cars.items():
        if cid not in live and not rec.get('sold'):
            rec['sold'] = today
            newly += 1

    week = iso_week(datetime.fromisoformat(today).date())
    weeks, picks = arch.setdefault('weeks', {}), arch.setdefault('weekly_pick', {})
    # new cars drip in (Dan, 20 December: "don't do 20 every Monday, do one a day and 3 extra on
    # Mondays"): Monday's first run starts the week's list with 3 cars, and the first run of
    # every day (Monday included) adds one more, so 4 on Monday and 10 by Sunday. The game shows
    # this week's and last week's lists together, newest first, so there's always plenty to play.
    # A car is never reused within six weeks, and a model is not repeated within the week.
    recent = set()
    for w in sorted(weeks)[-6:]:
        recent |= set(weeks[w]) | ({picks[w]} if picks.get(w) else set())
    if week not in weeks:
        # and a different model from the last four picks, so it isn't an M5 every week
        old_picks = {model_key(cars[p]['model']) for p in [picks[w] for w in sorted(picks)[-4:]] if p in cars}
        pool = {k: v for k, v in cars.items() if k not in recent and model_key(v['model']) not in old_picks}
        pick, _ = choose_week(pool or {k: v for k, v in cars.items() if k not in recent})
        weeks[week], picks[week] = [], pick
        for _ in range(MONDAY_EXTRA):
            cid = extra_car(cars, recent | set(weeks[week]) | {pick}, len(weeks[week]), set(weeks[week]) | {pick})
            if cid:
                weeks[week].append(cid)
        print('week %s: pick %s, Monday extras %s' % (week, pick, ', '.join(weeks[week])))
    added = arch.setdefault('added', {})
    if today not in added:
        cid = extra_car(cars, recent | set(weeks[week]) | {picks.get(week)}, len(weeks[week]), set(weeks[week]) | {picks.get(week)})
        if cid:
            weeks[week].append(cid)
            added[today] = cid
            print('added today: %s %s' % (cid, cars[cid]['model']))
    for d in [d for d in added if not d.startswith('_') and d < (datetime.fromisoformat(today) - timedelta(days=60)).date().isoformat()]:
        del added[d]
    featured = {cid for ten in weeks.values() for cid in ten} | {p for p in picks.values() if p}
    dropped = 0
    for cid in [k for k, v in cars.items() if v.get('sold') and k not in featured]:
        del cars[cid]
        dropped += 1

    # small same-site copies of the cars' main photos for the last two weeks' lists (Dan, 20
    # December: "can you beat my score?"). The photo site doesn't allow other sites to draw its
    # pictures, so the share picture made on the phone needs these. ~70KB each, about 30 at a time.
    cards_made = cards(cars, weeks, picks, week)

    # weekly photo check on sold cars
    checked = 0
    if arch.get('photo_check', '') <= (datetime.fromisoformat(today) - timedelta(days=7)).date().isoformat():
        for cid, rec in cars.items():
            if not rec.get('sold') or rec.get('dead'):
                continue
            keep = [u for u in rec.get('images', []) if alive(CDN + u + '-enlarged.jpg')]
            hero = rec.get('image') if rec.get('image') and alive(rec['image']) else None
            rec['images'], checked = keep, checked + 1
            if not hero:
                rec['image'] = (CDN + keep[0] + '-enlarged.jpg') if keep else None
            if not keep and not hero:
                rec['dead'] = True
        arch['photo_check'] = today

    arch['updated'] = datetime.now(ZoneInfo('Europe/London')).isoformat(timespec='minutes')
    tmp = OUT + '.tmp'
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(arch, f, ensure_ascii=False, separators=(',', ':'))
    os.replace(tmp, OUT)
    sold = sum(1 for v in cars.values() if v.get('sold'))
    print('cards: %d new' % cards_made)
    print('price-it cars: %d live, %d sold kept (%d new today, %d never featured dropped), %d photo checks' % (len(live), sold, newly, dropped, checked))
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Exception as e:
        print('error: %s' % e)
        sys.exit(1)
