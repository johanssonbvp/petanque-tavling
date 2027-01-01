import os,tempfile
ROT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BILD=tempfile.mkdtemp()+'/'
import asyncio,openpyxl
from playwright.async_api import async_playwright
M=ROT+'/test/'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); c=await b.new_context(viewport={'width':1360,'height':850},locale='sv-SE'); g=await c.new_page(); err=[]; g.on('pageerror',lambda e:err.append(str(e)))
        await g.goto('file://'+ROT+'/ut/Petanque-app.html')
        # äldre data med en enda lista
        await g.evaluate("""()=>localStorage.setItem('petanque-app-v1',JSON.stringify({tavlingar:[],aktiv:null,ranking:{'90001':7},rankingInfo:'Rankinglista: gammal.csv, 1 spelare.'}))"""); await g.reload(); print('uppgraderad',await g.evaluate("JSON.stringify(data.rankingar)"))
        nav=lambda v:g.click(f'nav [data-vy={v}]')
        async def imp(sel,f):
            async with g.expect_file_chooser() as fc: await g.click(sel)
            await (await fc.value).set_files(f); await g.wait_for_timeout(200)
        async def ny(f,klass):
            await nav('tavling'); await g.click('[data-gor=nyTavling]'); await g.keyboard.type('Prov '+f); await g.keyboard.press('Tab'); await g.select_option('[data-falt=form]',f); await g.select_option('[data-falt=klass]',klass); await nav('lag'); await imp('[data-gor=importLag]',M+'Deltagarlista.csv'); await g.click('#fraga [value=ja]')
        await ny('monrad','Veteran 65'); print((await g.inner_text('main p'))[-95:])
        open(BILD+'RankingV65.csv','wb').write(open(M+'Ranking.csv','rb').read())
        await imp('[data-gor=importRanking]',BILD+'RankingV65.csv'); print('gissad',await g.inner_text('#fraga .huvud')); await g.click('#fraga .huvud'); await g.wait_for_timeout(100)
        print('vald lista',await g.input_value('[data-falt=rankingval]'),'toppranking',await g.inner_text('tbody tr td.tal >> nth=0')); await g.screenshot(path=BILD+'n_lag.png')
        await g.select_option('[data-falt=rankingval]','Öppen'); print('bytt till Öppen',await g.inner_text('tbody tr td.tal >> nth=0')); await g.select_option('[data-falt=rankingval]','Veteran 65')
        await nav('lotta'); await g.select_option('[data-falt=perBana]','2'); await g.click('[data-gor=lottaAllt]'); B="x=>x.map(y=>y.value).join(' ')"; print('banor',await g.locator('[data-bana]').evaluate_all(B))
        k=g.locator('[data-bana]').first; await k.fill('20'); await g.keyboard.press('Tab'); await g.wait_for_timeout(80); print((await g.inner_text('#fraga p'))); await g.click('#fraga [value=ja]'); await g.wait_for_timeout(80); print(await g.locator('[data-bana]').evaluate_all(B))
        await k.fill('5a'); await g.keyboard.press('Tab'); await g.click('#fraga [value=ja]'); await g.wait_for_timeout(80); print(await g.locator('[data-bana]').evaluate_all(B)); await g.click('#angra'); print('ångra',(await g.locator('[data-bana]').evaluate_all(B))[:8])
        await g.locator('[data-bana]').nth(1).fill('x9'); await g.keyboard.press('Tab'); print(await g.inner_text('#besked'),await g.locator('[data-bana]').nth(1).input_value())
        for _ in range(5):
            r=g.locator('[data-poang]')
            for i in range(await r.count()): await r.nth(i).fill(str(13 if i%2==(i//4)%2 else i%11))
            await g.keyboard.press('Tab'); 
            if await g.locator('#nasta').get_attribute('data-gor')=='lotta': await g.click('#nasta')
        await nav('dokument')
        async def xl(d):
            async with g.expect_download() as dl: await g.click(f'[data-gor=excel][data-dok={d}]')
            q=await dl.value; await q.save_as(BILD+'x.xlsx'); w=openpyxl.load_workbook(BILD+'x.xlsx').active; rows=[r for r in w.iter_rows(values_only=True)]; print(q.suggested_filename,w.title,rows[0][0],rows[2],rows[3])
        for d in ('deltagare','perlag','ranking','matcher','stallning'): await xl(d)
        await nav('slutspel'); await g.click('[data-gor=lottaSlutspel]'); s=g.locator('[data-start]'); await s.nth(0).fill('13:30'); await g.keyboard.press('Tab'); await g.wait_for_timeout(100); print(await g.inner_text('#fraga h2')); await g.click('#fraga [value=ja]'); await g.wait_for_timeout(80); print(await s.evaluate_all(B)); await s.nth(4).fill('1500'); await g.keyboard.press('Tab')
        if await g.locator('#fraga[open]').count(): await g.click('#fraga [value=nej]')
        await g.wait_for_timeout(80); print('tid',await s.nth(4).input_value()); await s.nth(5).fill('29:00'); await g.keyboard.press('Tab'); print(await g.inner_text('#besked'),repr(await s.nth(5).input_value())); await g.screenshot(path=BILD+'n_sp.png')
        async with g.expect_popup() as pi: await g.click('#publik')
        q=await pi.value; await q.set_viewport_size({'width':1280,'height':720}); await q.screenshot(path=BILD+'n_p1.png'); await g.select_option('#publikval','slutspel'); await q.screenshot(path=BILD+'n_p2.png')
        await nav('dokument'); await xl('placeringar'); await g.evaluate("window.print=()=>{}"); await g.click('[data-gor=dokument][data-dok=schema]'); await g.pdf(path=BILD+'n_s.pdf',prefer_css_page_size=True)
        await g.set_viewport_size({'width':390,'height':800}); await nav('slutspel'); await g.screenshot(path=BILD+'n_m.png')
        print('FEL',err); await b.close()
asyncio.run(main())
