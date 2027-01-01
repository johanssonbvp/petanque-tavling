# Provar webbversionen på en riktig webbadress: utan internet, uppdatering, sparande, publikskärm och påminnelse
import os,asyncio,sys,shutil,tempfile,threading,functools,http.server
from playwright.async_api import async_playwright
ROT=os.path.dirname(os.path.dirname(os.path.abspath(__file__))); MAPP=tempfile.mkdtemp()+'/r'; os.makedirs(MAPP); shutil.copytree(ROT+'/ut/webb',MAPP+'/tavling'); fel=[]
class H(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(H,directory=MAPP)); threading.Thread(target=srv.serve_forever,daemon=True).start(); URL=f'http://127.0.0.1:{srv.server_port}/tavling/'
def kolla(n,v,i=''):
    print('ok ' if v else 'FEL',n,i)
    if not v: fel.append(n)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); c=await b.new_context(viewport={'width':1180,'height':820},locale='sv-SE',accept_downloads=True); g=await c.new_page(); sid=[]; ext=[]
        g.on('pageerror',lambda e:sid.append(str(e))); g.on('console',lambda m:sid.append(m.text) if m.type=='error' else None); c.on('request',lambda r:ext.append(r.url) if not r.url.startswith((URL,'blob:','data:','about:')) else None)
        await c.add_init_script("window.print=()=>{window.__p=(window.__p||0)+1}")
        await g.goto(URL); await g.evaluate("navigator.serviceWorker.ready.then(()=>1)")
        nav=lambda v:g.click(f'nav [data-vy={v}]')
        await g.click('[data-gor=nyTavling]'); await nav('lag')
        async with g.expect_file_chooser() as fc: await g.click('[data-gor=importLag]')
        await (await fc.value).set_files(ROT+'/test/Deltagarlista.csv'); await g.click('#fraga [value=ja]')
        kolla('ingen prick före lottning',not await g.locator('.osparad').count()); await nav('lotta'); await g.click('[data-gor=lottaAllt]'); await g.fill('#snabb','1 13 5'); await g.keyboard.press('Enter'); await g.wait_for_timeout(1200)
        kolla('prick när kopia saknas',await g.locator('.osparad').count()==1); await nav('sakerhet')
        async with g.expect_download() as d: await g.click('[data-gor=sparaFil]')
        fil=MAPP+'/k.json'; await (await d.value).save_as(fil); await g.wait_for_timeout(100); kolla('pricken försvinner',not await g.locator('.osparad').count())
        async with g.expect_popup() as pi: await g.click('#publik')
        pub=await pi.value; await g.wait_for_timeout(300); kolla('publikskärm','Omgång 1' in await pub.inner_text('#u')); await pub.close()
        await nav('dokument'); await g.locator('[data-gor=dokument]').first.click(); kolla('utskrift',await g.evaluate('window.__p')==1)
        async with g.expect_download() as d: await g.locator('[data-gor=excel]').first.click()
        kolla('Excel',(await d.value).suggested_filename.endswith('.xlsx')); await nav('hjalp'); kolla('märkt som webbversion','Webbversion' in await g.inner_text('main'))
        async with c.expect_page() as pi: await g.click('[data-gor=manual]')
        kolla('manual',True); await (await pi.value).close()
        # utan internet
        await g.reload(); await c.set_offline(True); await g.reload(); kolla('startar utan internet',await g.evaluate("tavling().omgangar[0].matcher.filter(arKlar).length")==1); await nav('omgangar'); await g.fill('#snabb','2 13 9'); await g.keyboard.press('Enter'); await g.wait_for_timeout(100); kolla('resultat utan internet',await g.evaluate("tavling().omgangar[0].matcher.filter(arKlar).length")==2); await c.set_offline(False)
        # ny version
        for f,a,b2 in(('index.html','<title>Petanque-app','<title>NY Petanque-app'),('sw.js','PREFIX + "','PREFIX + "ny')):
            s=open(MAPP+'/tavling/'+f,encoding='utf-8').read(); assert a in s; open(MAPP+'/tavling/'+f,'w',encoding='utf-8').write(s.replace(a,b2))
        await g.evaluate("caches.open('annan-app')"); await g.evaluate("navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>1)"); await g.wait_for_selector('#nyversion:visible'); kolla('byter inte av sig själv',not (await g.title()).startswith('NY'))
        await g.click('#nyversion'); await g.wait_for_timeout(1500); kolla('ny version laddad',(await g.title()).startswith('NY')); kolla('uppdaterad, tävlingen kvar',await g.evaluate("tavling().omgangar[0].matcher.filter(arKlar).length")==2); l=await g.evaluate("caches.keys()"); kolla('andra appars filer rörs inte',len(l)==2 and 'annan-app' in l,l)
        # telefon: öppna kopian från datorn i en annan webbläsare
        c2=await b.new_context(**p.devices['iPhone 13'],locale='sv-SE') if p.devices['iPhone 13'].get('default_browser_type')!='webkit' else await b.new_context(**{k:v for k,v in p.devices['iPhone 13'].items() if k!='default_browser_type'},locale='sv-SE')
        t=await c2.new_page(); t.on('pageerror',lambda e:sid.append(str(e))); await t.goto(URL); await t.click('[data-gor=nyTavling]'); await t.click('nav [data-vy=sakerhet]')
        async with t.expect_file_chooser() as fc: await t.click('[data-gor=aterstallFil]')
        await (await fc.value).set_files(fil); await t.wait_for_timeout(200); await t.click('nav [data-vy=omgangar]'); kolla('kopian öppnas på telefon',await t.locator('.match').count()==12,await t.evaluate('document.documentElement.scrollWidth')); await t.screenshot(path='/tmp/gr/tel.png')
        await g.screenshot(path='/tmp/gr/webb.png')
        kolla('inga anrop utanför adressen',not ext,ext[:3]); kolla('inga sidfel',not sid,sid[:3]); print('FEL',fel); await b.close()
asyncio.run(main()); sys.exit(bool(fel))
