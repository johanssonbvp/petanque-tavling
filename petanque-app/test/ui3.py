import os,tempfile
ROT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BILD=tempfile.mkdtemp()+'/'
import asyncio,sys
from playwright.async_api import async_playwright
U=ROT+'/test/'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); c=await b.new_context(viewport={'width':1360,'height':850},locale='sv-SE'); g=await c.new_page()
        err=[]; g.on('pageerror',lambda e:err.append(str(e)))
        await g.goto('file://'+ROT+'/ut/Petanque-app.html'); await g.evaluate("window.print=()=>{window.__p=(window.__p||0)+1}")
        async def imp(sel,f):
            async with g.expect_file_chooser() as fc: await g.click(sel)
            await (await fc.value).set_files(f)
        async def nav(v): await g.click(f'nav [data-vy={v}]')
        async def play(limit=400):
            n=0
            while n<limit:
                m=await g.evaluate("""()=>{const c=[...document.querySelectorAll('[data-tm]')].find(c=>{const i=[...c.querySelectorAll('[data-tpoang]')];return i.length==2&&i.every(x=>!x.disabled)&&i.some(x=>x.value==='')});return c&&c.dataset.tm}""")
                if not m: return n
                k=g.locator(f'[data-tm="{m}"]'); w=n%3!=0
                await k.locator('[data-tpoang=p1]').fill('13' if w else str(n%12)); await k.locator('[data-tpoang=p2]').fill(str(n%11) if w else '13'); await g.keyboard.press('Tab'); n+=1
        async def rundor():
            while True:
                r=g.locator('[data-poang]'); n=await r.count()
                for i in range(n): await r.nth(i).fill(str(13 if (i%2==0)==((i//2)%3!=0) else (i*5)%13))
                await g.keyboard.press('Tab')
                k=g.locator('#nasta')
                if await k.count() and await k.get_attribute('data-gor')=='lotta': await k.click()
                else: break
        pub=None
        for f in ['pool','cirkel','mayo','direkt','monrad','swiss','grupp']:
            await nav('tavling'); await g.click('[data-gor=nyTavling]'); await g.keyboard.type('Prov '+f); await g.keyboard.press('Tab')
            await g.fill('[data-falt=plats]','Motala'); await g.select_option('[data-falt=form]',f); await nav('lag')
            await imp('[data-gor=importLag]',U+'Deltagarlista.csv'); await g.click('#fraga [value=ja]')
            if f=='pool':
                await g.screenshot(path=BILD+'lag.png'); await imp('[data-gor=importRanking]',U+'Ranking.csv'); await g.wait_for_timeout(200); await g.click('#fraga .huvud'); await g.wait_for_timeout(300)
                await g.click('[data-gor=nyttLag]'); await g.fill('[name=l0]','90001'); print('licens ger',await g.input_value('[name=n0]')); await g.fill('[name=n1]','Alva As'); print('förslag',await g.locator('#spelarforslag option').count()); await g.click('#lagruta [value=ja]')
            await nav('lotta'); await g.click('[data-gor=foreslaSeed][data-n="4"]'); await g.wait_for_timeout(80)
            if f in('pool','direkt','swiss'): await g.screenshot(path=BILD+f'lotta_{f}.png',full_page=True)
            if f=='pool':
                await g.fill('[data-sp=antalSlutspel]','3'); await g.keyboard.press('Tab'); await g.fill('[data-sp=antal][data-n="1"]','8'); await g.keyboard.press('Tab'); await g.wait_for_timeout(60); print((await g.inner_text('.spval >> nth=1')).replace('\n',' ')[-90:]); await g.click('[data-gor=spForslag]')
            await g.click('[data-gor=lottaAllt]'); await g.wait_for_timeout(100)
            if not pub:
                async with g.expect_popup() as pi: await g.click('#publik')
                pub=await pi.value; await pub.set_viewport_size({'width':1280,'height':720}); await pub.screenshot(path=BILD+'pub1.png')
            if f in('pool','cirkel','mayo'):
                if f=='pool':
                    await g.click('#spbyt'); k=g.locator('.pool .bytlag'); a=await k.nth(0).inner_text(); await k.nth(0).drag_to(k.nth(6)); await g.wait_for_timeout(100); print('flytta lag',a==await g.locator('.pool .bytlag').nth(6).inner_text()); await g.click('#spbyt')
                ix=await g.evaluate("()=>[...document.querySelectorAll('.pool')].findIndex(p=>!p.innerText.includes('Vakant'))"); k=g.locator(f'.pool >> nth={ix}').locator('[data-tm]')
                for i in range(2): await k.nth(i).locator('[data-tpoang=p1]').fill('13'); await k.nth(i).locator('[data-tpoang=p2]').fill('4'); await g.keyboard.press('Tab')
                if f=='pool': await g.screenshot(path=BILD+'pool1.png')
                n=await play(); print(f,'poolmatcher',n+2,await g.inner_text('#poolraknare'))
                await g.screenshot(path=BILD+f'{f}.png')
                # rätta match 1 i pool 1
                await k.nth(0).locator('[data-tpoang=p1]').fill('2'); await g.keyboard.press('Tab'); await g.wait_for_timeout(80); await k.nth(0).locator('[data-tpoang=p2]').fill('13'); await g.keyboard.press('Tab'); await g.wait_for_timeout(100)
                while await g.locator('#fraga[open]').count(): 
                    if f=='pool': await g.screenshot(path=BILD+'ratta.png')
                    await g.click('#fraga [value=tom]'); await g.wait_for_timeout(100)
                print(' efter rättning kvar',await play(), await g.inner_text('#poolraknare'))
                await g.select_option('#publikval','stallning'); await pub.screenshot(path=BILD+f'pub_{f}.png')
            else:
                if f=='direkt': await g.screenshot(path=BILD+'direkt.png')
                await rundor()
                if f=='monrad':
                    print('banor kvar',await g.locator('[data-bana]').evaluate_all('x=>x.every(y=>y.value)'))
                    await g.click('[data-gor=omOmgang]'); await g.click('#fraga [value=ja]'); await g.wait_for_timeout(200); await rundor(); await g.screenshot(path=BILD+'monrad.png')
                if f=='grupp':
                    for o in range(5): await g.select_option('#valjOmgang',str(o)); await rundor()
            await nav('slutspel')
            if await g.locator('[data-gor=lottaSlutspel]').count(): await g.click('[data-gor=lottaSlutspel]')
            await g.wait_for_timeout(80); n=await play(); print(f,'slutspelsmatcher',n,'tavlor',await g.locator('.tavla').count(),'klara',await g.locator('.resultat h4').count())
            if f=='direkt':
                await g.screenshot(path=BILD+'direkt_sp.png',full_page=True); await nav('omgangar'); r=g.locator('[data-poang]'); v=[await r.nth(i).input_value() for i in (0,1)]; print(v)
                await r.nth(0).fill('3' if v[0]=='13' else '13'); await g.keyboard.press('Tab'); await g.wait_for_timeout(100)
                if await g.locator('#fraga[open]').count(): print((await g.inner_text('#fraga p'))[:110].replace('\n',' ')); await g.click('#fraga [value=behall]')
                await r.nth(1).fill('13' if v[0]=='13' else '3'); await g.keyboard.press('Tab'); await g.wait_for_timeout(100)
                if await g.locator('#fraga[open]').count(): await g.click('#fraga [value=behall]')
            await g.select_option('#publikval','slutspel'); await pub.screenshot(path=BILD+f'pubs_{f}.png')
            await nav('dokument'); ids=await g.locator('[data-gor=dokument]:not(:disabled)').evaluate_all('x=>x.map(y=>y.dataset.dok)')
            for d in ids:
                await g.click(f'[data-dok={d}][data-gor=dokument]'); await g.wait_for_timeout(30)
                if (f,d) in [('pool','pooler'),('pool','etiketter'),('pool','schema'),('pool','rapport'),('monrad','lagkort'),('grupp','grupper'),('grupp','deltagare'),('direkt','schema'),('cirkel','pooler')]:
                    await g.pdf(path=BILD+f'{f}_{d}.pdf',prefer_css_page_size=True,format='A4')
            async with g.expect_download() as dl: await g.click('[data-gor=sbfFil]')
            q=await dl.value; await q.save_as(BILD+'sbf_'+f+'.txt'); print(f,len(ids),'dokument',q.suggested_filename)
            if f=='pool': await g.screenshot(path=BILD+'dokument.png')
            await nav('stallning'); await nav('sakerhet')
        await nav('hjalp'); await g.screenshot(path=BILD+'hjalp.png',full_page=True)
        # sen anmälan på vakant plats i pool + ta bort lag
        await nav('tavling'); await g.locator('[data-gor=oppna]').first.click(); await nav('lotta'); await g.click('[data-gor=borjaOm]'); await g.click('#fraga [value=ja]'); await g.click('[data-gor=lottaAllt]'); await nav('lag'); await g.click('[data-gor=nyttLag]'); await g.fill('[name=n0]','Sen Anmäld'); await g.click('#lagruta [value=ja]')
        await nav('omgangar'); n=await g.locator('[data-gor=fyllVakans]').count(); await g.locator('[data-gor=fyllVakans]').first.click(); await g.locator('#fraga button').nth(1).click(); await g.wait_for_timeout(100); print('vakanta',n,'sen anmäld inne',await g.locator('.pool',has_text='Sen Anmäld').count())
        await nav('lag'); await g.locator('[data-gor=utga]').first.click(); print(await g.inner_text('#fraga h2')); await g.click('#fraga [value=ja]'); await nav('omgangar'); print('vakant efter borttag',await g.locator('.pool',has_text='Vakant').count()); await play(); print(await g.inner_text('#poolraknare')); await nav('slutspel'); await play(); print('klara slutspel',await g.locator('.resultat h4').count())
        await g.set_viewport_size({'width':390,'height':800}); await nav('tavling'); await g.locator('[data-gor=oppna]').first.click(); await nav('omgangar'); await g.screenshot(path=BILD+'mob.png'); print('bredd',await g.evaluate('document.documentElement.scrollWidth'))
        print('FEL',err); await b.close()
asyncio.run(main())
