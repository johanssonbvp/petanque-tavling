# Provar nyheterna i version 0.8: ångra, kopior, banordning, 13-kontroll, snabbinmatning, avprickning, klocka och kopiering
import os,tempfile,asyncio,sys
from playwright.async_api import async_playwright
ROT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); U=ROT+'/test/'
BILD=(sys.argv[1] if len(sys.argv)>1 else tempfile.mkdtemp())+'/'
fel=[]
def kolla(namn,villkor,info=''):
    print('ok ' if villkor else 'FEL',namn,info)
    if not villkor: fel.append(namn)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); c=await b.new_context(viewport={'width':1366,'height':768},locale='sv-SE'); g=await c.new_page()
        sid=[]; g.on('pageerror',lambda e:sid.append(str(e)))
        await c.add_init_script("if(window.name!=='petanque-publik'){window.__lop=[];window.datorn={sparaKopia:n=>{(window.__kop=window.__kop||[]).push(n)},sparaLopande:(i,n,t)=>window.__lop.push([i,n,t.length]),visaPdf(){},oppnaManual(){},vidMeny(){}}}")
        await g.goto('file://'+ROT+'/ut/Petanque-app.html'); ev=g.evaluate; nav=lambda v:g.click(f'nav [data-vy={v}]')
        async def imp(sel,f):
            async with g.expect_file_chooser() as fc: await g.click(sel)
            await (await fc.value).set_files(U+f); await g.wait_for_timeout(120)
        async def ny(namn,form):
            await nav('tavling'); await g.click('[data-gor=nyTavling]'); await g.fill('[data-falt=namn]',namn); await g.keyboard.press('Tab'); await g.select_option('[data-falt=form]',form); await nav('lag')
            await imp('[data-gor=importLag]','Deltagarlista.csv'); await g.click('#fraga [value=ja]')
        oppen=lambda: g.locator('#fraga[open]').count()
        await ny('A','monrad')
        # avprickning
        await g.click('[data-gor=avprickning]'); await g.fill('[data-falt=avgift]','200'); await g.keyboard.press('Tab'); await g.click('[data-gor=allaPaPlats]')
        await g.locator('[data-pricka=betalt]').nth(0).check(); await g.locator('[data-pricka=paPlats]').nth(1).uncheck(); await g.locator('[data-pricka=paPlats]').nth(3).uncheck()
        kolla('avprickning',await g.inner_text('#pricktext')=='22 av 24 lag på plats · 1 av 24 har betalat (200 kr av 4\u00a0800 kr)',await g.inner_text('#pricktext')); await g.screenshot(path=BILD+'n_lag.png')
        await nav('lotta'); await g.click('[data-gor=lottaAllt]'); await g.wait_for_timeout(50); await g.click('#fraga [value=utan]'); await g.wait_for_timeout(80)
        kolla('lotta utan',await ev("tavling().omgangar[0].matcher.length")==11 and await ev("tavling().lag.filter(l=>l.utgatt).length")==2)
        await g.click('#angra'); kolla('ångra lottning',await ev("tavling().omgangar.length+tavling().lag.filter(l=>l.utgatt).length")==0)
        await nav('lotta'); await g.click('[data-gor=lottaAllt]'); await g.wait_for_timeout(50); await g.click('#fraga [value=alla]'); await g.wait_for_timeout(80)
        # ordning och täthet
        banor=await ev("[...document.querySelectorAll('.match .banval')].map(x=>+x.value)"); kolla('banordning',banor==sorted(banor) and len(banor)==12)
        syns=await ev("[...document.querySelectorAll('.match')].filter(e=>e.getBoundingClientRect().bottom<=innerHeight).length"); print('   rader som syns:',syns,'av 12, radhöjd',await ev("document.querySelector('.match').offsetHeight")); await g.screenshot(path=BILD+'n_omg.png')
        # ett resultat = ett steg
        r=g.locator('[data-poang]'); n0=await ev('tavling().logg.length'); await r.nth(0).fill('13'); await g.keyboard.press('Enter'); await g.keyboard.type('5'); await g.keyboard.press('Enter'); await g.wait_for_timeout(60)
        kolla('en loggrad',await ev('tavling().logg.length')==n0+1,await ev('tavling().logg[0].text'))
        await r.nth(1).fill('7'); await g.keyboard.press('Tab'); await g.wait_for_timeout(60); kolla('rättelse loggas',(await ev('tavling().logg[0].text')).endswith('13–5 ändrat till 13–7'))
        await g.click('#angra'); kolla('ångra rättelse',await r.nth(1).input_value()=='5'); await g.click('#angra'); kolla('ett tryck tömmer resultatet',await r.nth(0).input_value()+await r.nth(1).input_value()=='')
        # 13-kontrollen
        await r.nth(0).fill('1'); await g.keyboard.press('Enter'); await g.keyboard.type('7'); await g.keyboard.press('Enter'); await g.wait_for_timeout(120); kolla('fråga utan 13',await oppen()==1); await g.screenshot(path=BILD+'n_13.png')
        await g.click('#fraga [value=nej]'); await g.wait_for_timeout(50); kolla('tillbaka till rutan',await ev("document.activeElement===document.querySelector('[data-poang]')")); 
        await g.keyboard.type('13'); await g.keyboard.press('Enter'); await g.keyboard.press('Enter'); await g.wait_for_timeout(100); kolla('ingen fråga med 13',await oppen()==0 and await r.nth(0).input_value()=='13')
        await r.nth(2).fill('9'); await g.keyboard.press('Enter'); await g.keyboard.type('8'); await g.keyboard.press('Enter'); await g.wait_for_timeout(100); await g.click('#fraga [value=ja]'); await g.wait_for_timeout(60); kolla('godkänt 9–8',await g.locator('.match .status').nth(1).inner_text()=='Klar')
        # snabbinmatning
        async def snabb(t): await g.fill('#snabb',t); s=await g.inner_text('#snabbsvar'); await g.press('#snabb','Enter'); await g.wait_for_timeout(60); return s
        print('  ',await snabb('8 13 7')); kolla('snabb bana',await ev("(m=>m.p1+'-'+m.p2)(tavling().omgangar[0].matcher.find(m=>m.bana===8))")=='13-7'); await g.screenshot(path=BILD+'n_snabb.png')
        kolla('snabb ett steg',await ev('angraLista.at(-1).foreResultat')=='' )
        l=await ev("(m=>hittaLag(m.lag2).nr)(tavling().omgangar[0].matcher.find(m=>m.bana===6))"); print('  ',await snabb(f'L{l} 13 2')); kolla('snabb lagnummer',await ev("(m=>m.p1+'-'+m.p2)(tavling().omgangar[0].matcher.find(m=>m.bana===6))")=='2-13')
        for t,del_ in (('8 13 7','redan resultatet'),('77 13 1','ingen match'),('5 14 2','mellan 0 och 13'),('5 13 13','Oavgjort'),('hej','Skriv bana')): s=await snabb(t); kolla('snabb nekar '+t,del_ in s,s)
        await snabb('5 3 8'); kolla('snabb frågar utan 13',await oppen()==1); await g.click('#fraga [value=nej]'); await g.wait_for_timeout(50); kolla('sparas inte',await ev("tavling().omgangar[0].matcher.find(m=>m.bana===5).p1")is None)
        await g.fill('#snabb','')
        # återstår
        await g.click('[data-gor=filter][data-v=kvar]'); k=await g.locator('.match:visible').count(); kvar=int(await g.inner_text('#antalKvar')); kolla('filter återstår',k-kvar in(0,1),f'{k} synliga, {kvar} återstår'); await g.click('[data-gor=filter][data-v=alla]')
        # fasta knappar
        await ev("document.querySelector('.match:last-child').scrollIntoView();scrollTo(0,99999)"); await g.wait_for_timeout(60)
        kolla('knappar syns efter rullning',await ev("[$('nasta'),$('snabb'),document.querySelector('nav [data-vy=hjalp]')].every(e=>{const r=e.getBoundingClientRect(),x=document.elementFromPoint(r.x+8,r.y+8);return r.top>0&&r.bottom<=innerHeight&&(x===e||e.contains(x))})")); await g.screenshot(path=BILD+'n_rullat.png')
        # ångra i rätt tävling
        await ny('B','pool'); na=await ev("JSON.stringify(data.tavlingar[1].lag)"); await nav('tavling'); await g.locator('[data-gor=oppna]').first.click(); await g.click('#angra')
        kolla('ångra rör inte B',await g.inner_text('#namn')=='A' and na==await ev("JSON.stringify(data.tavlingar[1].lag)"),await g.inner_text('#besked'))
        await g.locator('[data-gor=taBortTavling]').nth(1).click(); await g.click('#fraga [value=ja]'); await g.wait_for_timeout(50); await g.click('#angra'); kolla('borttagen tävling tillbaka',await ev("data.tavlingar.length")==2 and na==await ev("JSON.stringify(data.tavlingar[1].lag)") and await g.inner_text('#namn')=='A')
        # kopiera
        await g.locator('[data-gor=kopieraTavling]').nth(0).click(); await g.screenshot(path=BILD+'n_kopia.png'); await g.click('#fraga [value=lag]'); await g.wait_for_timeout(60)
        kolla('kopia',await ev("(t=>t.lag.length===24&&!t.omgangar.length&&t.avgift===200&&t.lag.every(l=>!l.nr&&!l.paPlats&&!l.betalt&&!data.tavlingar[0].lag.some(x=>x.id===l.id)))(tavling())"))
        await g.click('#angra'); kolla('ångra kopia',await ev("data.tavlingar.length")==2)
        # pool: kopior under spelet, snabb med flera matcher på en bana
        await g.locator('[data-gor=oppna]').last.click(); await nav('lotta'); await g.click('[data-gor=lottaAllt]'); await ev('window.__kop=[]')
        s=await snabb('1 13 4'); kolla('flera på banan',s.startswith('Flera matcher'),s); print('  ',await snabb('L1 13 4')); kolla('snabb i pool',await ev("tavling().pooler[0].matcher[0].p1")==13); await g.screenshot(path=BILD+'n_pool.png')
        kolla('pool en loggrad',(await ev('tavling().logg[0].text')).endswith(', 13–4'),await ev('tavling().logg[0].text'))
        await ev("""async()=>{for(let v=0;v<400;v++){const l=allaSpelmatcher(tavling()).find(l=>matchSpelbar(l)&&!arKlar(l.m));if(!l||l.tavla)break;await sattTradpoang(l.m.id,'p1',13);await sattTradpoang(l.m.id,'p2',v%11)}rita()}""")
        # rättelse som avbryts lämnar inget steg efter sig
        q=g.locator('.pool [data-tm]').nth(0).locator('[data-tpoang]'); fore=await ev("tavling().pooler.map(p=>p.matcher.map(m=>m.p1+'-'+m.p2)).join()"); ant=await ev('angraLista.length')
        await q.nth(0).fill('4'); await g.keyboard.press('Tab'); await g.wait_for_timeout(80)
        await q.nth(1).fill('13'); await g.keyboard.press('Tab'); await g.wait_for_timeout(120); kolla('fråga om berörda',await oppen()==1); await g.click('#fraga [value=nej]'); await g.wait_for_timeout(80)
        kolla('avbruten rättelse',fore==await ev("tavling().pooler.map(p=>p.matcher.map(m=>m.p1+'-'+m.p2)).join()") and ant==await ev('angraLista.length'))
        await nav('slutspel'); b1=await ev("spelbaraNu(tavling()).filter(l=>l.tavla)[0]&&hittaLag(spelbaraNu(tavling()).filter(l=>l.tavla)[0].lag1).nr"); print('  ',await snabb(f'L{b1} 13 9')); await g.screenshot(path=BILD+'n_slut.png')
        await ev("""async()=>{for(let v=0;v<400;v++){const l=allaSpelmatcher(tavling()).find(l=>matchSpelbar(l)&&!arKlar(l.m));if(!l)break;await sattTradpoang(l.m.id,'p1',13);await sattTradpoang(l.m.id,'p2',v%11)}rita()}""")
        kolla('kopior under spelet',await ev('window.__kop.length')>=4,await ev('window.__kop.length')); await g.wait_for_timeout(1700); kolla('löpande fil',await ev('window.__lop.length')>0)
        # klocka
        await g.click('#klocka'); await g.fill('#klockmin','30'); await g.keyboard.press('Tab'); await g.click('[data-klocka=start]'); await g.wait_for_timeout(300); await g.screenshot(path=BILD+'n_klocka.png'); await g.click('[data-klocka=stang]')
        kolla('klockan går',(await g.inner_text('#klocka')) in('30:00','29:59'))
        async with g.expect_popup() as pi: await g.click('#publik')
        pub=await pi.value; await pub.set_viewport_size({'width':1280,'height':720}); await g.wait_for_timeout(400); kolla('klocka på publikskärm',(await pub.inner_text('#k')) in ('30:00','29:59')); await pub.screenshot(path=BILD+'n_pub.png')
        await g.select_option('#publikval','klocka'); await g.wait_for_timeout(350); await pub.screenshot(path=BILD+'n_pubklocka.png')
        await g.click('#klocka'); await g.click('[data-klocka=paus]'); t1=await g.inner_text('#klocktid'); await g.wait_for_timeout(1200); kolla('paus',t1==await g.inner_text('#klocktid')); await g.click('[data-klocka=plus]'); kolla('+1 minut',(await g.inner_text('#klocktid')).startswith('Pausad')==False and (await g.inner_text('#klocktid')).startswith('30:')); await g.click('[data-klocka=start]'); await g.click('[data-klocka=stang]')
        await g.reload(); await g.wait_for_timeout(300); kolla('klockan överlever omstart',(await g.inner_text('#klocka')).startswith('30:')); kolla('samma sida efter omstart',await ev('vy')=='slutspel')
        await ev("signal=()=>{window.__ljud=(window.__ljud||0)+1};0"); await ev("klocka.slut=Date.now()+300"); await g.wait_for_timeout(900); kolla('tiden är ute',await g.inner_text('#klocka')=='Tiden är ute' and await ev('window.__ljud')==1); await g.select_option('#publikval','klocka'); await g.wait_for_timeout(100)
        await g.click('#klocka'); await g.check('#klocktidsspel'); await g.click('[data-klocka=noll]'); await g.click('[data-klocka=stang]'); kolla('tidsspel',await ev('tavling().tidsspel'))
        # smal skärm
        await g.set_viewport_size({'width':390,'height':800})
        for v in('omgangar','lag','slutspel'): await nav(v); kolla('ryms på telefon '+v,await ev('document.documentElement.scrollWidth')<=390,await ev('document.documentElement.scrollWidth'))
        kolla('inga sidfel',not sid,sid); print('FEL',fel); await b.close()
asyncio.run(main()); sys.exit(bool(fel))
