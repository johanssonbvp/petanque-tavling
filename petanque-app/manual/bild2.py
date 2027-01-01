import os
ROT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROT+'/manual')
import asyncio
from playwright.async_api import async_playwright
rows=[l.rstrip('\r\n').split(';') for l in open('../test/Deltagarlista.csv',encoding='cp1252')]
lic=[]
for r in rows:
    for i in (0,4): lic.append(f"{r[i+2]};{r[i+3]};{r[i]};{r[i+1]};H;50")
nya=["Assar Björkmark EKB","Beata Cederhäll EKB","Didrik Fjällmo EKB","Elvira Granvik EKB","Gösta Hagtorn EKB","Hedda Islund EKB","Ivar Klintare EKB","Lovisa Myrskog VIK","Malte Pilström SOL"]
for i,x in enumerate(nya): f,e,k=x.split(); lic.append(f"{95001+i};{k};{f};{e};H;50")
open('../test/Licensregister.csv','w',encoding='cp1252').write('\r\n'.join(lic)+'\r\n')
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--lang=sv-SE']); c=await b.new_context(viewport={'width':1180,'height':860},device_scale_factor=2,locale='sv-SE'); g=await c.new_page()
        await g.goto('file://'+ROT+'/ut/Petanque-app.html'); await g.add_style_tag(content='#besked{display:none!important}'); await g.click('[data-gor=nyTavling]'); await g.keyboard.type('Vårklotet'); await g.keyboard.press('Tab'); await g.select_option('[data-falt=form]','pool'); await g.click('nav [data-vy=lag]')
        async def imp(s,f):
            async with g.expect_file_chooser() as fc: await g.click(s)
            await (await fc.value).set_files(f); await g.wait_for_timeout(200); await g.click('#fraga .huvud') if await g.locator('#fraga[open]').count() else None
        await imp('[data-gor=importLag]','../test/Deltagarlista.csv'); await imp('[data-gor=importRanking]','../test/Ranking.csv'); await imp('[data-gor=importRegister]','../test/Licensregister.csv'); await g.wait_for_timeout(100)
        await g.screenshot(path='b/lagny.png'); await g.click('[data-gor=avprickning]'); await g.fill('[data-falt=avgift]','200'); await g.keyboard.press('Tab')
        for n in range(9): await g.locator('[data-pricka=paPlats]').nth(n).check()
        for n in range(6): await g.locator('[data-pricka=betalt]').nth(n).check()
        await g.evaluate('document.activeElement.blur();scrollTo(0,0)'); await g.set_viewport_size({'width':1180,'height':560}); await g.screenshot(path='b/pricka.png'); await g.set_viewport_size({'width':1180,'height':860}); await g.click('[data-gor=avprickning]'); i=await g.evaluate("tavling().lag[0].id")
        await g.click('nav [data-vy=lotta]'); await g.click('[data-gor=lottaAllt]'); r=g.locator('[data-tpoang]'); await r.nth(0).fill('13'); await r.nth(1).fill('6'); await g.keyboard.press('Tab')
        await g.click('nav [data-vy=lag]'); await g.click(f'[data-gor=bytSpelare][data-id="{i}"]'); await g.locator('[name=bytut]').nth(1).check(); await g.click('[data-licens="95002"]'); await g.evaluate("document.querySelector('#bytLista').scrollTop=0"); await g.locator('#bytruta').screenshot(path='b/byt.png')
        await g.click('[data-byt=avbryt]'); await g.set_viewport_size({'width':390,'height':800}); await g.click(f'[data-gor=bytSpelare][data-id="{i}"]'); await g.locator('[name=bytut]').nth(1).check(); await g.click('[data-licens="95002"]'); await g.screenshot(path='b/bytm.png'); print('bredd',await g.evaluate('document.documentElement.scrollWidth')); await b.close()
asyncio.run(main())
