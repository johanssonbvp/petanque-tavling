import os
ROT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
os.chdir(ROT+'/manual')
import asyncio,random
from playwright.async_api import async_playwright
random.seed(4)
F="Alva Bo Cilla David Elsa Folke Greta Hugo Inga Jonny Karin Ludvig Mona Nils Olga Peder Rut Sixten Tyra Ulf Vera Yngve Agda Birger Cajsa Drago Ester Frans Gun Halvar Iris Jarl Kerstin Lage Maj Nore Orvar Pia Ragnar Siv Torvald Ulla Valter Ylva Arvid Berta Curt Dagny".split()
E="Asplid Björkmark Cederhäll Dalgren Ekstubbe Fjällmo Granvik Hagtorn Islund Järnbo Klintare Lövhage Myrskog Nävergren Odalmark Pilström Rönnvall Sandvak Tallhed Udderyd Vassholm Ypperud Ängsberg Örnfalk".split()
K="EKB LÖV SOL VIK ÅSB TAL NÄS HED".split()
lag=[];rank=[]
for i in range(24):
    k=K[i%8]; l=[]
    for j in (0,1):
        f=F[2*i+j]; e=E[(i*5+j*11)%24]; lic=90001+2*i+j; l+=[f,e,str(lic),k]
        if (i*7+j)%3: rank.append(f"{f};{e};{lic};{k};{(i*37+j*13)%60+1}")
    lag.append(';'.join(l)+f';;070-000 {i:02d} 00')
open('../test/Deltagarlista.csv','w',encoding='cp1252').write('\r\n'.join(lag)+'\r\n'); open('../test/Ranking.csv','w',encoding='cp1252').write('\r\n'.join(rank)+'\r\n')
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(args=['--lang=sv-SE'],env={'LANGUAGE':'sv','LANG':'sv_SE.UTF-8'}); c=await b.new_context(viewport={'width':1180,'height':760},device_scale_factor=2,locale='sv-SE'); g=await c.new_page(); err=[]; g.on('pageerror',lambda e:err.append(str(e)))
        await g.goto('file://'+ROT+'/ut/Petanque-app.html'); await g.add_style_tag(content='#besked{display:none!important}*{caret-color:transparent}')
        nav=lambda v:g.click(f'nav [data-vy={v}]')
        async def imp(sel,f):
            async with g.expect_file_chooser() as fc: await g.click(sel)
            await (await fc.value).set_files(f); await g.wait_for_timeout(200)
        async def bild(n,h=None,sel=None):
            await g.evaluate("document.activeElement.blur()"); await g.mouse.move(5,755)
            if sel: await g.locator(sel).first.screenshot(path=f'b/{n}.png'); return
            if h: await g.set_viewport_size({'width':1180,'height':h})
            await g.wait_for_timeout(120); await g.evaluate("window.scrollTo(0,0)"); await g.screenshot(path=f'b/{n}.png'); await g.set_viewport_size({'width':1180,'height':760})
        async def ny(namn,form):
            await nav('tavling'); await g.click('[data-gor=nyTavling]'); await g.keyboard.type(namn); await g.keyboard.press('Tab'); await g.fill('[data-falt=plats]','Exempelhallen'); await g.keyboard.press('Tab'); await g.select_option('[data-falt=form]',form)
        async def spela(stopp=999):
            n=0
            while n<stopp:
                m=await g.evaluate("()=>{const c=[...document.querySelectorAll('[data-tm]')].find(c=>{const i=[...c.querySelectorAll('[data-tpoang]')];return i.length==2&&i.every(x=>!x.disabled)&&i.some(x=>x.value==='')});return c&&c.dataset.tm}")
                if not m: return
                k=g.locator(f'[data-tm="{m}"]'); w=random.random()<.6; s=str(random.randint(2,12)); await k.locator('[data-tpoang=p1]').fill('13' if w else s); await k.locator('[data-tpoang=p2]').fill(s if w else '13'); await g.keyboard.press('Tab'); n+=1
        async def rond(antal=999):
            r=g.locator('[data-poang]'); n=min(await r.count(),antal*2)
            for i in range(0,n,2):
                w=random.random()<.5; s=str(random.randint(2,12)); await r.nth(i).fill('13' if w else s); await r.nth(i+1).fill(s if w else '13')
            await g.keyboard.press('Tab')
        async def lagin(): await nav('lag'); await imp('[data-gor=importLag]','../test/Deltagarlista.csv'); await g.click('#fraga [value=ja]')
        await ny('Vårklotet','pool'); await g.fill('[data-falt=datum]','2027-04-17'); await g.keyboard.press('Tab'); await nav('tavling'); await bild('tavling',660)
        await lagin(); await imp('[data-gor=importRanking]','../test/Ranking.csv'); await g.click('#fraga .huvud'); await g.wait_for_timeout(150); await nav('lotta'); await g.click('[data-gor=foreslaSeed][data-n="4"]'); await nav('lag'); await bild('lag',560)
        await nav('lotta'); await bild('lotta',860); await g.click('[data-gor=lottaAllt]'); await spela(20); await bild('pooler',820)
        await nav('slutspel'); await g.select_option('#valjSlutspel',index=1); await nav('omgangar'); await spela(); await nav('slutspel'); await g.select_option('#valjSlutspel',index=1); await spela(8); await g.locator('[data-start]').nth(-1).fill('15:00'); await g.keyboard.press('Tab'); await g.locator('[data-start]').nth(-2).fill('14:15'); await g.keyboard.press('Tab'); await g.set_viewport_size({'width':1560,'height':900}); await g.evaluate("document.activeElement.blur()"); await g.wait_for_timeout(100); await g.evaluate("window.scrollTo(0,0);document.querySelector('.trad-ram').scrollLeft=0"); await g.screenshot(path='b/slutspel.png'); await g.set_viewport_size({'width':1180,'height':760})
        async with g.expect_popup() as pi: await g.click('#publik')
        q=await pi.value; await q.set_viewport_size({'width':1280,'height':720}); await g.select_option('#publikval','slutspel'); await q.wait_for_timeout(100); await q.screenshot(path='b/publik.png'); await q.close()
        # rättning
        await nav('omgangar'); k=g.locator('.pool >> nth=1').locator('[data-tm]').first; v=await k.locator('[data-tpoang=p1]').input_value(); a,b2=('5','13') if v=='13' else ('13','5')
        await k.locator('[data-tpoang=p1]').fill(a); await g.keyboard.press('Tab'); await g.wait_for_timeout(120)
        if not await g.locator('#fraga[open]').count(): await k.locator('[data-tpoang=p2]').fill(b2); await g.keyboard.press('Tab'); await g.wait_for_timeout(120)
        await g.locator('#fraga').screenshot(path='b/ratta.png'); await g.click('#fraga [value=nej]')
        await nav('dokument'); await bild('dokument',1000); await nav('sakerhet'); await bild('sakerhet',470)
        await ny('Höstklotet','swiss'); await lagin(); await nav('lotta'); await g.click('[data-gor=lottaAllt]')
        await rond(); await g.click('#nasta'); await rond(5); await bild('omgang',640); await rond(); await g.click('#nasta'); await rond(); await nav('stallning'); await bild('stallning',560)
        await ny('Sommarklotet','grupp'); await lagin(); await nav('lotta'); await g.fill('[data-falt=antalGrupper]','6'); await g.keyboard.press('Tab'); await g.wait_for_timeout(80); await g.click('[data-gor=lottaAllt]')
        for o in range(3): await g.select_option('#valjOmgang',str(o)); await rond()
        await nav('stallning'); await bild('grupp',620)
        print('fel',err); await b.close()
asyncio.run(main())
