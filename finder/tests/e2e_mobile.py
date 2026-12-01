"""python3 finder/tests/e2e_mobile.py [base_url]
Mobile (390 x 844) layout checks on the finder: the Revvy button lives inside the sticky bar on the form (label at
first load, round icon once scrolled) and in the sticky header on results, never over an input, value, card text or chip; the model and spec chip lists are capped at two rows
plus picked chips, with working Show all toggles; the results summary chips show a More cue when they overflow;
Revvy's mini card lists every matched criterion. PREVIEW mode, nothing leaves the browser."""
import asyncio, sys
from playwright.async_api import async_playwright
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8811/finder/'
fails = []
def check(ok, msg):
    print(('ok ' if ok else 'FAIL ') + msg)
    if not ok: fails.append(msg)
RECT = "(s)=>{const r=document.querySelector(s).getBoundingClientRect();return {t:r.top,b:r.bottom,l:r.left,r:r.right}}"
def hit(a, b): return not (a['b'] <= b['t'] or a['t'] >= b['b'] or a['r'] <= b['l'] or a['l'] >= b['r'])
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True)
        pg = await ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
        await pg.goto(BASE, wait_until='networkidle'); await pg.evaluate('localStorage.clear()'); await pg.reload(wait_until='networkidle')
        await pg.wait_for_function("document.querySelector('#stockCount').textContent.indexOf('cars')>0", timeout=30000)
        def inside(a, b): return a['t'] >= b['t'] - 0.5 and a['b'] <= b['b'] + 0.5 and a['l'] >= b['l'] - 0.5 and a['r'] <= b['r'] + 0.5
        CTRLS = "#reqForm input:not([type=checkbox]), #reqForm select, #reqForm .seg button, #reqForm .tick, #reqForm .chip:not([hidden]), #reqForm output, #reqForm .val, #monthlyOut, #cashOut, #reqForm .lnk:not([hidden])"
        VIS = "(q)=>Array.from(document.querySelectorAll(q)).filter(e=>e.offsetParent).map(e=>{const r=e.getBoundingClientRect();return {t:r.top,b:r.bottom,l:r.left,r:r.right,n:(e.id||e.className||e.tagName)+''}})"
        # first load: the labelled pill sits inside the sticky bar, beside Show my matches, covering nothing
        st = await pg.evaluate("(()=>{const f=document.querySelector('#revvyFab');return {inBar:!!f.closest('.sticky-go'),ic:f.classList.contains('ic'),lab:f.getAttribute('aria-label')}})()")
        fab = await pg.evaluate(RECT, '#revvyFab'); go = await pg.evaluate(RECT, '#goBtn'); bar = await pg.evaluate(RECT, '.sticky-go')
        check(st['inBar'] and not hit(fab, go) and inside(fab, bar), 'first load: Revvy button sits in the sticky bar beside the button, no overlap (%s)' % ('round icon' if st['ic'] else 'labelled pill'))
        check(st['lab'] == 'Ask Revvy', 'Revvy button aria-label is "Ask Revvy"')
        ctl = await pg.evaluate(VIS, CTRLS)
        bg = await pg.evaluate("getComputedStyle(document.querySelector('.sticky-go')).backgroundColor")
        check(bg.startswith('rgb(') and not st['ic'], 'first load: labelled pill inside the solid bar (%s), so it covers nothing the bar does not' % bg)
        gl = await pg.evaluate("Math.round(document.querySelector('#goBtn').getBoundingClientRect().height)")
        check(gl <= 70, 'first load: Show my matches stays on one line beside the pill (button %d px tall)' % gl)
        check(not [c for c in ctl if c['b'] <= bar['t'] + 0.5 and hit(c, fab)], 'first load: no input or value above the bar is under the Revvy pill (the pill takes no space outside the bar)')
        # every scroll position: the button stays inside the bar and never sits over an input or value above the bar
        H = await pg.evaluate("document.documentElement.scrollHeight - innerHeight"); pts = list(range(60, int(H), 120)) + [int(H)]; bad = []
        for y in pts:
            await pg.evaluate("(y)=>window.scrollTo(0,y)", y); await pg.wait_for_timeout(60)
            fab = await pg.evaluate(RECT, '#revvyFab'); go = await pg.evaluate(RECT, '#goBtn'); bar = await pg.evaluate(RECT, '.sticky-go')
            ic = await pg.evaluate("document.querySelector('#revvyFab').classList.contains('ic')")
            w = fab['r'] - fab['l']
            if not ic or w > 56 or hit(fab, go) or not inside(fab, bar): bad.append('y%d layout ic=%s w=%.0f' % (y, ic, w))
            for c in await pg.evaluate(VIS, CTRLS):
                if c['b'] <= bar['t'] + 0.5 and hit(c, fab): bad.append('y%d %s' % (y, c['n']))
        check(not bad, 'at %d scroll points the button is a round icon (52 px) inside the bar, never over an input or value %s' % (len(pts), bad[:5]))
        inputs = await pg.evaluate("Array.from(document.querySelectorAll('#reqForm input:not([type=checkbox]), #reqForm select, #reqForm .seg, #reqForm .tick')).map((e,i)=>{e.dataset.t='i'+i;return 'i'+i})")
        for t in inputs:
            await pg.evaluate("(t)=>document.querySelector('[data-t='+t+']').scrollIntoView({block:'center'})", t); await pg.wait_for_timeout(30)
            r = await pg.evaluate(RECT, '[data-t=%s]' % t); bar = await pg.evaluate(RECT, '.sticky-go')
            if hit(r, bar): check(False, 'input %s covered when centred' % t)
        check(True, '%d form controls checked centred on screen, none covered' % len(inputs))
        await pg.evaluate("window.scrollTo(0, document.body.scrollHeight)"); await pg.wait_for_timeout(200)
        last = await pg.evaluate(RECT, '#radius'); pc = await pg.evaluate(RECT, '#postcode'); mm = await pg.evaluate(RECT, '#maxMiles')
        bar = await pg.evaluate(RECT, '.sticky-go')
        check(not any(hit(x, bar) for x in (last, pc, mm)), 'at the bottom of the form, postcode, travel and mileage fields sit clear of the bar')
        await pg.evaluate("window.scrollTo(0,0)"); await pg.wait_for_timeout(100)
        for box, btn, name in (('#modelChips', '#moreModels', 'models'), ('#specChips', '#moreSpecs', 'specs')):
            rows = await pg.evaluate("(s)=>new Set(Array.from(document.querySelectorAll(s+' .chip')).filter(c=>!c.hidden).map(c=>c.offsetTop)).size", box)
            total = await pg.evaluate("(s)=>document.querySelectorAll(s+' .chip').length", box)
            shown = await pg.evaluate("(s)=>Array.from(document.querySelectorAll(s+' .chip')).filter(c=>!c.hidden).length", box)
            check(rows <= 2 and shown < total, '%s capped: %d rows, %d of %d chips shown' % (name, rows, shown, total))
            await pg.click(btn); await pg.wait_for_timeout(100)
            shown2 = await pg.evaluate("(s)=>Array.from(document.querySelectorAll(s+' .chip')).filter(c=>!c.hidden).length", box)
            label = await pg.text_content(btn)
            check(shown2 == total and 'fewer' in label, '%s Show all reveals all %d (%s)' % (name, total, label.strip()))
            last_chip = await pg.evaluate("(s)=>{const c=Array.from(document.querySelectorAll(s+' .chip'));const x=c[c.length-1];x.click();return x.dataset.v}", box)
            await pg.click(btn); await pg.wait_for_timeout(100)
            vis = await pg.evaluate("([s,v])=>{const c=Array.from(document.querySelectorAll(s+' .chip')).find(c=>c.dataset.v===v);return !c.hidden && c.dataset.s!=='0'}", [box, last_chip])
            check(vis, '%s: a picked chip beyond row two stays visible when collapsed (%s)' % (name, last_chip))
            await pg.evaluate("([s,v])=>{const c=Array.from(document.querySelectorAll(s+' .chip')).find(c=>c.dataset.v===v);c.click();if(c.dataset.s!=='0')c.click()}", [box, last_chip])
        await pg.evaluate("dsFinder.setReq({budget_type:'monthly',monthly_gbp:550,flexible:false,body:['suv'],fuel:['hybrid'],models:['X3'],specs:['feat:heated','sp:carplay','feat:hud','feat:pano'],specs_must:['feat:heated'],max_miles:30000,year_from:2022})")
        await pg.click('#goBtn'); await pg.wait_for_timeout(600)
        more = await pg.evaluate("!document.querySelector('#sumMore').hidden && document.querySelector('#sumWrap').classList.contains('more')")
        txt = await pg.text_content('#sumMore')
        check(more, 'summary chips overflow shows the fade and cue "%s"' % txt)
        await pg.click('#sumMore'); await pg.wait_for_timeout(700)
        sl = await pg.evaluate("document.querySelector('#sumChips').scrollLeft")
        check(sl > 0, 'More cue scrolls the chips (scrollLeft %d)' % sl)
        # results: a 44 px round icon in the sticky header, never over card text or chips at any scroll point
        st = await pg.evaluate("(()=>{const f=document.querySelector('#revvyFab'),r=f.getBoundingClientRect();return {inTop:!!f.closest('.top'),ic:f.classList.contains('ic'),w:r.width,h:r.height}})()")
        check(st['inTop'] and st['ic'] and abs(st['w'] - 44) <= 1 and abs(st['h'] - 44) <= 1, 'results: Revvy is a %.0fx%.0f round icon in the sticky header' % (st['w'], st['h']))
        H = await pg.evaluate("document.documentElement.scrollHeight - innerHeight"); pts = list(range(0, int(min(H, 6000)), 150)) + [int(H)]; bad = []
        for y in pts:
            await pg.evaluate("(y)=>window.scrollTo(0,y)", y); await pg.wait_for_timeout(40)
            fab = await pg.evaluate(RECT, '#revvyFab'); top = await pg.evaluate(RECT, '.top')
            if not inside(fab, top): bad.append('y%d outside header' % y)
            for c in await pg.evaluate(VIS, "#viewRes .card *, #viewRes .summary-chips span, #viewRes button, #viewRes select, #viewRes h1, #viewRes h2, #viewRes p"):
                if c['t'] >= top['b'] - 0.5 and hit(c, fab): bad.append('y%d %s' % (y, c['n']))
        check(not bad, 'results: at %d scroll points no card text, chip or control sits under the icon %s' % (len(pts), bad[:5]))
        await pg.evaluate("window.scrollTo(0,0); document.querySelector('#openSaved').hidden=false"); await pg.wait_for_timeout(100)
        rs = await pg.evaluate("['.brand','#openSaved','#revvyFab','#topWa'].map(s=>{const r=document.querySelector(s).getBoundingClientRect();return {t:r.top,b:r.bottom,l:r.left,r:r.right}})")
        ov = any(hit(rs[a], rs[c]) for a in range(4) for c in range(a + 1, 4))
        check(not ov and rs[3]['r'] <= 390, 'results header fits at 390 px with Saved shown too (no overlap, right edge %.0f)' % rs[3]['r'])
        await pg.evaluate("document.querySelector('#openSaved').hidden=true")
        await pg.click('#revvyFab'); await pg.wait_for_timeout(700); await pg.click('#chatQuick button:nth-child(2)'); await pg.wait_for_timeout(200)
        await pg.evaluate("document.querySelector('#chatText').value='show me'"); 
        await pg.fill('#chatText', 'hybrid X3 with heated seats'); await pg.press('#chatText', 'Enter'); await pg.wait_for_selector('#chatLog .mini-why', timeout=8000)
        chips = await pg.evaluate("Array.from(document.querySelectorAll('#chatLog .mini-why')).pop().innerText.split('\\n').filter(Boolean)")
        want = await pg.evaluate("dsFinderScore.matched(dsFinder.rank().list[0].s)")
        check([c for c in chips if not c.endswith('?')] == want and len(want) >= 5, 'Revvy mini card lists every matched criterion: ' + ', '.join(chips))
        ph = await pg.get_attribute('#chatText', 'placeholder'); w = await pg.evaluate("(()=>{const i=document.querySelector('#chatText');const c=document.createElement('canvas').getContext('2d');c.font=getComputedStyle(i).font;return [c.measureText(i.placeholder).width, i.clientWidth-32]})()")
        check(w[0] <= w[1], 'chat placeholder "%s" fits (%.0f of %.0f px)' % (ph, w[0], w[1]))
        check(not errs, 'no page errors ' + str(errs))
        await b.close()
    print('RESULT e2e_mobile', 'FAILED ' + str(len(fails)) if fails else 'all passed'); sys.exit(1 if fails else 0)
asyncio.run(main())
