"""python3 finder/tests/e2e_consistency.py [base_url] [screenshot_dir]
Headless Chrome against a local server of the repo root (default http://127.0.0.1:8811/finder/).
Checks: Revvy and the results show the same match % for the best car after Revvy adds to the search; Revvy says
what it added; the results re-rank; the default saved search name is model first; Book a call is a WhatsApp call
request with no booking page link. PREVIEW mode, nothing leaves the browser."""
import asyncio, re, sys
from urllib.parse import unquote
from playwright.async_api import async_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8811/finder/'
SHOTS = sys.argv[2] if len(sys.argv) > 2 else ''
SEARCH = "{budget_type:'monthly',monthly_gbp:550,flexible:false,body:['suv'],fuel:['electric','hybrid'],models:[],models_must:false,specs:['feat:heated','sp:carplay','feat:pano'],specs_must:['feat:heated'],max_miles:30000,year_from:2022,new_used:'either'}"
fails = []
def check(ok, msg):
    print(('ok ' if ok else 'FAIL ') + msg)
    if not ok: fails.append(msg)
async def run(p, name, vp, mobile):
    b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = await b.new_context(viewport=vp, device_scale_factor=2 if mobile else 1, is_mobile=mobile, has_touch=mobile)
    pg = await ctx.new_page(); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    await pg.goto(BASE, wait_until='networkidle')
    await pg.evaluate("localStorage.clear()"); await pg.reload(wait_until='networkidle')
    await pg.wait_for_function("document.querySelector('#stockCount').textContent.indexOf('cars')>0", timeout=30000)
    await pg.evaluate("dsFinder.setReq(" + SEARCH + ")"); await pg.click('#goBtn'); await pg.wait_for_timeout(800)
    before = await pg.evaluate("document.querySelector('.car .ring span').firstChild.textContent")
    await pg.click('#revvyFab'); await pg.wait_for_timeout(900)
    await pg.fill('#chatText', 'Do you have a hybrid X3 with a head up display?'); await pg.press('#chatText', 'Enter')
    await pg.wait_for_selector('#chatLog .mini', timeout=10000); await pg.wait_for_timeout(500)
    said = await pg.evaluate("Array.from(document.querySelectorAll('#chatLog .g-m.bot')).map(e=>e.innerText).join(' | ')")
    check('I have added' in said and 'X3' in said and 'head' in said.lower() and 're-ranked' in said, name + ': Revvy says what it added (' + re.sub(r'\s+', ' ', said)[-220:] + ')')
    mini = await pg.evaluate("document.querySelector('#chatLog .mini b').textContent")
    m = re.search(r'^(.*)\s\u00b7 (\d+)%$', mini.strip())
    card = await pg.evaluate("({t:document.querySelector('.car h3').textContent, p:document.querySelector('.car .ring span').firstChild.textContent, id:document.querySelector('.car').dataset.id})")
    revvy_id = await pg.evaluate("document.querySelector('#chatLog .mini').dataset.car")
    check(m is not None and m.group(2) + '%' == card['p'] and m.group(1).replace('\u00a0', ' ') == card['t'].replace('\u00a0', ' ') and revvy_id == card['id'], name + ': Revvy best match "%s" equals top result "%s %s"' % (mini, card['t'], card['p']))
    chips = await pg.evaluate("Array.from(document.querySelectorAll('#sumChips span')).map(e=>e.textContent)")
    check('X3' in chips and 'Head up display' in chips, name + ': results re-ranked on the new search ' + str(chips))
    shared = await pg.evaluate("(function(){var r=dsFinder.rank(), top=r.list[0]; return top.s.pct === dsFinderScore.score(top.car, dsFinder.req()).pct})()")
    check(shared, name + ': shared ranking equals a fresh score call')
    if SHOTS: await pg.screenshot(path=SHOTS + '/' + name + '-6-revvy-and-results-same-score.png')
    await pg.click('#chatClose'); await pg.click('.car'); await pg.wait_for_timeout(500)
    sheet = await pg.evaluate("document.querySelector('#dRing span').firstChild.textContent")
    check(sheet == card['p'], name + ': car sheet shows the same %s' % sheet)
    call = await pg.evaluate("document.querySelector('#dCta [data-lead=call]').href")
    txt = unquote(call.split('text=')[1])
    check(call.startswith('https://wa.me/447827138197?text=') and txt.startswith('Hi Dan, could you give me a call about the ') and txt.endswith('? Best time: '), name + ': Book a call is a WhatsApp call request: ' + txt)
    await pg.click('#detail [data-close]'); await pg.click('#saveSearch'); await pg.wait_for_timeout(400)
    label = await pg.input_value('#tLabel')
    check(label == 'Hybrid X3 under \u00a3550/m', name + ': default saved search name "%s"' % label)
    if SHOTS: await pg.screenshot(path=SHOTS + '/' + name + '-7-saved-search-name.png')
    html = await pg.content()
    check('cal.com' not in html.lower(), name + ': no cal.com link on the page')
    check(not errs, name + ': no page errors ' + str(errs))
    await b.close()
async def main():
    async with async_playwright() as p:
        await run(p, 'mobile', {'width': 390, 'height': 844}, True)
        await run(p, 'desktop', {'width': 1366, 'height': 900}, False)
    print('RESULT e2e_consistency', 'FAILED ' + str(len(fails)) if fails else 'all passed')
    sys.exit(1 if fails else 0)
asyncio.run(main())
