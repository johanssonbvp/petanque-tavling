import os,tempfile
ROT=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BILD=tempfile.mkdtemp()+'/'
import asyncio
from playwright.async_api import async_playwright
M=ROT+'/test/'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); g=await (await b.new_context(viewport={'width':1280,'height':1000})).new_page(); err=[]; g.on('pageerror',lambda e:err.append(str(e)))
        await g.goto('file://'+ROT+'/ut/Petanque-app.html')
        for f in('pool','direkt','monrad'):
            await g.click('nav [data-vy=tavling]'); await g.click('[data-gor=nyTavling]'); await g.select_option('[data-falt=form]',f); await g.click('nav [data-vy=lag]')
            async with g.expect_file_chooser() as fc: await g.click('[data-gor=importLag]')
            await (await fc.value).set_files(M+'Deltagarlista.csv'); await g.click('#fraga [value=ja]')
            if f!='monrad':
                await g.click('nav [data-vy=lotta]'); s=await g.input_value('[data-falt=friSeed]'); await g.select_option('[data-falt=friSeed]','ja'); await g.screenshot(path=BILD+f'f_{f}.png'); await g.click('[data-gor=lottaAllt]'); await g.click('nav [data-vy=slutspel]'); await g.click('[data-gor=taBortSlutspel]'); await g.click('#fraga [value=ja]'); await g.wait_for_timeout(100)
            else: await g.click('nav [data-vy=lotta]'); await g.click('[data-gor=lottaAllt]'); await g.click('nav [data-vy=slutspel]'); s='-'
            print(f,'standard',s,'nu',await g.input_value('[data-falt=friSeed]')); 
            if f!='monrad': await g.click('[data-gor=lottaSlutspel]'); print(await g.locator('.tavla').count())
        print('FEL',err); await b.close()
asyncio.run(main())
