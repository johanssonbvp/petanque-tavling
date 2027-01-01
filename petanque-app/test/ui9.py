# Provar version 0.9: lag som bryter, lediga banor, B-slutspel för lag som stått över, råd och tävlingsledare
import os,tempfile,asyncio,sys
from playwright.async_api import async_playwright
ROT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); BILD=(sys.argv[1] if len(sys.argv)>1 else tempfile.mkdtemp())+'/'
fel=[]
def kolla(n,v,i=''):
    print('ok ' if v else 'FEL',n,i)
    if not v: fel.append(n)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); g=await b.new_page(viewport={'width':1366,'height':768}); sid=[]; g.on('pageerror',lambda e:sid.append(str(e)))
        await g.goto('file://'+ROT+'/ut/Petanque-app.html'); ev=g.evaluate; nav=lambda v:g.click(f'nav [data-vy={v}]')
        async def ny(form,bort=0):
            await nav('tavling'); await g.click('[data-gor=nyTavling]'); await g.select_option('[data-falt=form]',form); await g.fill('[data-falt=ledare]','Lena Ledare'); await g.fill('[data-falt=domare]','Dag Domare'); await nav('lag')
            async with g.expect_file_chooser() as fc: await g.click('[data-gor=importLag]')
            await (await fc.value).set_files(ROT+'/test/Deltagarlista.csv'); await g.click('#fraga [value=ja]')
            if bort: await ev("n=>andra('färre lag',()=>{tavling().lag.splice(-n)})",bort)
            await nav('lotta')
        # schweizer med 8 banor
        await ny('swiss'); kolla('råd om omgångar','minst 5 omgångar' in await g.inner_text('main')); await g.fill('[data-falt=antalBanor]','8'); await g.keyboard.press('Tab'); await g.screenshot(path=BILD+'v_lotta.png'); await g.click('[data-gor=lottaAllt]')
        kolla('4 matcher väntar',await g.locator('.status',has_text='Väntar på bana').count()==4); await g.screenshot(path=BILD+'v_vantar.png')
        await g.fill('#snabb','3 13 5'); await g.keyboard.press('Enter'); await g.wait_for_timeout(60); kolla('ledig bana delas ut',await g.locator('.status',has_text='Väntar på bana').count()==3,await g.inner_text('#besked')); kolla('bana 3 igen',await ev("tavling().omgangar[0].matcher.filter(m=>m.bana===3).length")==2)
        await g.fill('#snabb','3 13 9'); await g.keyboard.press('Enter'); await g.wait_for_timeout(60); kolla('snabb på återanvänd bana',await ev("tavling().omgangar[0].matcher.filter(arKlar).length")==2)
        await g.click('#angra'); kolla('ångra banan',await ev("tavling().omgangar[0].matcher.filter(m=>m.bana===3).length")==2 and await ev("tavling().omgangar[0].matcher.filter(arKlar).length")==1)
        # avhopp före spelad match
        async def utga(lid): await nav('lag'); await g.click(f'[data-gor=utga][data-id="{lid}"]'); await g.wait_for_timeout(50)
        o=await ev("(m=>m.lag1)(tavling().omgangar[0].matcher.find(m=>!arKlar(m)))"); await utga(o); await g.click('#fraga [value=ja]'); await nav('omgangar'); kolla('walkover',await g.locator('.status',has_text='Walkover').count()==1); await g.screenshot(path=BILD+'v_wo.png')
        await ev("()=>{const o=tavling().omgangar[0];o.matcher.filter(m=>!arKlar(m)).forEach((m,i)=>{sattPoang(o,m,'p1',13);sattPoang(o,m,'p2',i)})}"); await g.click('#nasta'); kolla('utgånget lag lottas inte',await ev("o=>!tavling().omgangar[1].matcher.some(m=>m.lag1===o||m.lag2===o)",o))
        v=await ev("(m=>[m.lag1,m.lag2])(tavling().omgangar[0].matcher.find(m=>arKlar(m)&&!m.wo&&m.lag2))"); plats="id=>(r=>[r.vinster,r.spelade].join())(raknaStallning(tavling()).find(r=>r.lag.id===id))"
        fore=await ev(plats,v[0]); await utga(v[1]); await g.screenshot(path=BILD+'v_fraga.png'); await g.click('#fraga [value=stryk]'); await g.wait_for_timeout(50); kolla('struket resultat',fore!=await ev(plats,v[0]),[fore,await ev(plats,v[0])]); await g.click('#angra'); kolla('ångra avhopp',fore==await ev(plats,v[0]))
        await utga(v[1]); await g.click('#fraga [value=rakna]'); await g.wait_for_timeout(50); kolla('räknas kvar',fore==await ev(plats,v[0])); await g.click(f'[data-gor=utga][data-id="{v[1]}"]'); await g.wait_for_timeout(50); kolla('återinfört',await ev("id=>!hittaLag(id).utgatt&&!tavling().omgangar[1].matcher.some(m=>m.wo&&(m.lag1===id||m.lag2===id))",v[1]))
        # grupp med råd
        await ny('grupp',1); await g.fill('[data-falt=antalGrupper]','4'); await g.keyboard.press('Tab'); await g.wait_for_timeout(50); r=await g.inner_text('main'); kolla('råd om grupper','en match mindre' in r,[x for x in r.split('\n') if 'match mindre' in x])
        # direkt med 23 lag: ett lag står över
        await ny('direkt',1); kolla('råd om direkt','Ett lag står över' in await g.inner_text('main'),[x for x in (await g.inner_text('main')).split('\n') if 'står över' in x]); await g.screenshot(path=BILD+'v_direkt.png'); await g.fill('[data-falt=antalBanor]','5'); await g.keyboard.press('Tab'); await g.click('[data-gor=lottaAllt]'); await nav('slutspel'); kolla('text vid förlust i A','vid förlust i A' in await g.inner_text('main')); await g.screenshot(path=BILD+'v_slut.png',full_page=True)
        await ev("""async()=>{for(let v=0;v<400;v++){const l=allaSpelmatcher(tavling()).find(l=>matchSpelbar(l)&&!arKlar(l.m)&&l.m.bana);if(!l)break;await sattTradpoang(l.m.id,'p1',v%3?13:v%12);await sattTradpoang(l.m.id,'p2',v%3?v%12:13)}rita()}""")
        kolla('alla placerade',await ev("tavling().slutspel.tavlor.flatMap(x=>slutresultat(x,tavling())).length")==23); await nav('dokument'); await ev("window.print=()=>{}"); await g.click('[data-gor=dokument][data-dok=rapport]'); kolla('tävlingsledare på rapporten',await ev("document.getElementById('utskrift').textContent.includes('Lena Ledare')&&document.getElementById('utskrift').textContent.includes('Dag Domare')"))
        # pool: lag bryter efter första matchen, får walkover resten av vägen
        await ny('pool'); await g.click('[data-gor=lottaAllt]'); await ev("async()=>{const l=spelbaraNu(tavling())[0];window.__u=l.lag1;await sattTradpoang(l.m.id,'p1',13);await sattTradpoang(l.m.id,'p2',1)}"); u=await ev('window.__u'); await utga(u); await g.click('#fraga [value=ja]'); await nav('omgangar')
        await ev("async()=>{const p=raknaPooler(tavling())[0];const l=p.matcher[1];await sattTradpoang(l.m.id,'p1',13);await sattTradpoang(l.m.id,'p2',2)}"); await g.wait_for_timeout(50); await nav('stallning'); await nav('omgangar'); kolla('walkover i vinnarmatchen',await ev("raknaPooler(tavling())[0].matcher[2].m.wo===true") and await g.locator('.pmatch .status',has_text='Walkover').count()==1); await g.screenshot(path=BILD+'v_pool.png')
        await nav('lag'); await g.click(f'[data-gor=utga][data-id="{u}"]'); await g.wait_for_timeout(60); kolla('återinförd i poolen',await ev("!raknaPooler(tavling())[0].matcher[2].m.wo&&raknaPooler(tavling())[0].matcher[2].m.p1===null"))
        # ändrat antal banor efter lottning
        await ny('monrad'); await g.click('[data-gor=lottaAllt]'); await nav('lotta'); await g.fill('[data-falt=antalBanor]','6'); await g.keyboard.press('Tab'); await g.wait_for_timeout(50); kolla('färre banor efter lottning',await ev("tavling().omgangar[0].matcher.filter(m=>m.bana).length")==6); await g.fill('[data-falt=antalBanor]','0'); await g.keyboard.press('Tab'); await g.wait_for_timeout(50); kolla('alla får bana igen',await ev("new Set(tavling().omgangar[0].matcher.map(m=>m.bana)).size")==12)
        await ev("DAGENS_HANDLINGAR.klocka;HANDLINGAR.nastaOmgang()"); kolla('menyval nästa omgång nekar','alla resultat' in await g.inner_text('#besked'))
        await ev("()=>{const o=tavling().omgangar[0];o.matcher.forEach((m,i)=>{sattPoang(o,m,'p1',13);sattPoang(o,m,'p2',i)})}"); await ev("HANDLINGAR.nastaOmgang()"); kolla('menyval nästa omgång',await ev("tavling().omgangar.length")==2)
        kolla('inga sidfel',not sid,sid); print('FEL',fel); await b.close()
asyncio.run(main()); sys.exit(bool(fel))
