const {_electron}=require('playwright-core');(async()=>{const fs=require('fs');fs.rmSync('/tmp/hem',{recursive:true,force:true});fs.mkdirSync('/tmp/hem/Documents',{recursive:true});
const a=await _electron.launch({args:['--no-sandbox','.'],env:{...process.env,HOME:'/tmp/hem',XDG_CONFIG_HOME:'/tmp/hem/.config',PETANQUE_PROV:'1'}});const w=await a.firstWindow();const err=[];w.on('pageerror',e=>err.push(e.message));
const meny=(x,y)=>a.evaluate(({Menu},[x,y])=>{const m=Menu.getApplicationMenu().items.find(i=>i.label===x);m.submenu.items.find(i=>i.label===y).click()},[x,y]);
await w.waitForTimeout(500);await meny('&Arkiv','Ny tävling');await w.waitForTimeout(300);await w.selectOption('[data-falt=form]','cirkel');
await meny('&Visa','Skapa lag');await w.waitForTimeout(200);for(let i=0;i<8;i++){await w.click('[data-gor=nyttLag]');await w.fill('[name=n0]','Åsa Prov'+i);await w.keyboard.press('Enter');await w.waitForTimeout(120)}
await w.click('nav [data-vy=lotta]');await w.click('[data-gor=lottaAllt]');await w.waitForTimeout(300);await meny('&Skapa dokument','Alla dokument');await w.waitForTimeout(200);
for(const d of ['pooler','schema','etiketter']){await w.click(`[data-gor=pdf][data-dok=${d}]`);await w.waitForTimeout(1500)}
const ls=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?ls(d+'/'+e.name):[d+'/'+e.name+' '+fs.statSync(d+'/'+e.name).size]);
const d=await a.evaluate(({app})=>app.getPath('documents'));console.log(ls(d+'/Petanque-app').join('\n'),'\nfel',err);await a.close()})().catch(e=>{console.error(e);process.exit(1)})
