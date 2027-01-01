import os,tempfile
ROT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BILD=tempfile.mkdtemp()+'/'
import asyncio
from playwright.async_api import async_playwright
T=ROT+'/test/'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); c=await b.new_context(viewport={'width':1280,'height':900},locale='sv-SE'); g=await c.new_page(); err=[]; g.on('pageerror',lambda e:err.append(str(e)))
        await g.goto('file://'+ROT+'/ut/Petanque-app.html'); nav=lambda v:g.click(f'nav [data-vy={v}]')
        async def imp(s,f):
            async with g.expect_file_chooser() as fc: await g.click(s)
            await (await fc.value).set_files(T+f); await g.wait_for_timeout(300)
        await g.click('[data-gor=nyTavling]'); await g.select_option('[data-falt=form]','pool'); await nav('lag')
        await imp('[data-gor=importLag]','Deltagarlista.csv'); await g.click('#fraga [value=ja]')
        await imp('[data-gor=importRegister]','Deltagarlista.csv'); print('fel fil:',await g.inner_text('#fraga h2')); await g.click('#fraga [value=ja]')
        await g.locator('[data-gor=bytSpelare]').first.click(); print('utan register:',(await g.inner_text('#bytLista'))[:45]); await g.click('[data-byt=avbryt]')
        await imp('[data-gor=importRanking]','Ranking.csv'); await g.click('#fraga .huvud'); await g.wait_for_timeout(200)
        await imp('[data-gor=importRegister]','Licensregister.csv'); print('import:',await g.inner_text('#besked'))
        print('register',await g.evaluate("[spelarregister.length,spelarregister.filter(x=>x[4]).length,registerinfo.antal]"))
        q=await g.evaluate("""()=>{const t=tavling(),m=new Set(t.lag.flatMap(l=>l.spelare.map(s=>s.licens))),l=t.lag[0],r=spelarregister.filter(x=>x[4]&&!m.has(x[0]));
          return {id:l.id,klubb:l.spelare[0].klubb,samma:r.find(x=>x[3]===l.spelare[0].klubb),annan:r.find(x=>x[3]!==l.spelare[0].klubb),upptagen:t.lag[3].spelare[0],olic:(spelarregister.find(x=>!x[4])||[])[0]}}""")
        # före lottning
        await g.locator(f'[data-gor=bytSpelare][data-id="{q["id"]}"]').click(); print('förvald klubb rätt',await g.input_value('#bytKlubb')==q['klubb'],'rader',await g.locator('.bytrad').count(),'knapp låst',await g.is_disabled('[data-byt=klar]'))
        await g.fill('#bytText',q['samma'][2]); await g.locator('[name=bytut]').nth(1).check(); await g.click(f'[data-licens="{q["samma"][0]}"]'); await g.wait_for_timeout(50); print('varningar samma klubb:',await g.locator('.bytvarning li').count()); await g.click('[data-byt=klar]')
        print('bytt:',await g.evaluate("a=>{const s=hittaLag(a[0]).spelare;return s.length===2&&s[1].licens===a[1]&&!!s[1].efternamn}",[q['id'],q['samma'][0]]),'|',await g.evaluate("/^Bytte spelare i /.test(tavling().logg[0].text)"))
        await g.click('#angra'); print('ångrat:',await g.evaluate("a=>hittaLag(a[0]).spelare[1].licens!==a[1]",[q['id'],q['samma'][0]]))
        # under tävlingen, från grundspelet
        await nav('lotta'); await g.click('[data-gor=lottaAllt]'); r=g.locator('[data-tpoang]'); await r.nth(0).fill('13'); await r.nth(1).fill('6'); await g.keyboard.press('Tab')
        await g.click('.knappar [data-gor=bytSpelare]'); await g.select_option('#bytLag',q['id']); await g.locator('[name=bytut]').nth(0).check()
        await g.fill('#bytText',q['upptagen']['licens']); print('annat lag spärrat:',await g.is_disabled(f'[data-licens="{q["upptagen"]["licens"]}"]'),'| alla klubbar-notis:','Visar alla' in await g.inner_text('#bytLista'))
        if q['olic']: await g.fill('#bytText',q['olic']); await g.click(f'[data-licens="{q["olic"]}"]'); print('utan licens:', 'licensfilen' in await g.inner_text('#bytSummering'))
        await g.fill('#bytText',q['annan'][0]); await g.keyboard.press('Enter'); print([ (await x.inner_text())[:62] for x in await g.locator('.bytvarning li').all()]); nr=await g.evaluate("a=>hittaLag(a).nr",q['id'])
        await g.click('[data-byt=klar]'); print('nr kvar',nr==await g.evaluate("a=>hittaLag(a).nr",q['id']),'syns i poolen',await g.locator('.pool',has_text=q['annan'][2]).count()>0)
        # ändra-rutan spärrar
        await nav('lag'); await g.click(f'[data-gor=redigeraLag][data-id="{q["id"]}"]'); await g.fill('[name=l1]',q['upptagen']['licens']); await g.click('#lagruta [value=ja]'); print('Ändra spärrar:','redan med' in await g.inner_text('#lagfel')); await g.click('#lagruta [value=nej]')
        # utgånget lag vars spelare flyttat
        sp=await g.evaluate("()=>{const l=tavling().lag.find(x=>x.id!==tavling().lag[0].id&&!allaSpelmatcher(tavling()).some(m=>harPoang(m.m)&&(m.lag1===x.id||m.lag2===x.id)));return [l.id,l.spelare[0].licens]}")
        await g.click(f'[data-gor=utga][data-id="{sp[0]}"]'); await g.click('#fraga [value=ja]'); await g.wait_for_timeout(80); await g.click(f'[data-gor=bytSpelare][data-id="{q["id"]}"]'); await g.locator('[name=bytut]').nth(1).check(); await g.fill('#bytText',sp[1]); await g.click(f'[data-licens="{sp[1]}"]'); await g.click('[data-byt=klar]'); await g.click(f'[data-gor=utga][data-id="{sp[0]}"]'); print('återinför stoppas:','spelar nu i' in await g.inner_text('#besked'))
        await nav('slutspel'); print('knapp slutspel',await g.locator('.knappar [data-gor=bytSpelare]').count()); await nav('dokument')
        async with g.expect_download() as dl: await g.click('[data-gor=excel][data-dok=deltagare]')
        await dl.value
        await g.reload(); print('kvar efter omstart',await g.evaluate("[spelarregister.length,registerinfo.antal]"),'FEL',err); await b.close()
asyncio.run(main())
