const {_electron}=require('playwright-core');(async()=>{const fs=require('fs');fs.rmSync('/tmp/hem',{recursive:true,force:true});fs.mkdirSync('/tmp/hem',{recursive:true});
const a=await _electron.launch({args:['--no-sandbox','.'],env:{...process.env,HOME:'/tmp/hem',XDG_CONFIG_HOME:'/tmp/hem/.config',PETANQUE_PROV:'1'}});const w=await a.firstWindow();await w.waitForTimeout(400);
const f=await a.evaluate(({app})=>app.getPath('userData'))+'/Petanque-app manual.pdf',st=()=>fs.existsSync(f)&&fs.statSync(f).size;
await a.evaluate(({Menu})=>{Menu.getApplicationMenu().items.at(-1).submenu.items.find(i=>i.label==='Manual (PDF)').click()});await w.waitForTimeout(400);console.log('via meny',st());fs.unlinkSync(f);
await w.click('nav [data-vy=hjalp]');await w.click('[data-gor=manual]');await w.waitForTimeout(400);console.log('via knapp',st(),'original',fs.statSync('program/manual.pdf').size);await a.close()})().catch(e=>{console.error(e);process.exit(1)})
