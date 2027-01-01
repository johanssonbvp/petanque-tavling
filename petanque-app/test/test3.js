const L=require('./test-lib.js'),assert=require('assert');
const mk=(n,o={})=>({form:'grupp',forstaBana:1,undvikKlubb:true,omgangar:[],grupper:[],pooler:[],spVal:[],slutspel:null,lag:[...Array(n)].map((_,i)=>({id:'L'+i,namn:'L'+i,spelare:[{namn:'x',klubb:'K'+i%8}],lott:Math.random(),seedad:i<(o.s||0)}))});
const spela=m=>{const w=Math.random()<.5,p=Math.floor(Math.random()*13);m.p1=w?13:p;m.p2=w?p:13};
let krock1=0,krockK=0,N=0;
for(let q=0;q<1500;q++){const n=6+Math.floor(Math.random()*27),g=1+Math.floor(Math.random()*Math.floor(n/3));const t=mk(n,{s:Math.min(4,g)});
 t.grupper=L.lottaGrupper(t,g);const z=t.grupper.map(x=>x.lag.length);assert(Math.max(...z)-Math.min(...z)<=1);assert(new Set(t.grupper.flatMap(x=>x.lag)).size===n);
 assert(t.grupper.every(x=>x.lag.filter(i=>+i.slice(1)<Math.min(4,g)).length<=1));
 if(g>=4)t.grupper.forEach(x=>{const k=x.lag.map(i=>+i.slice(1)%8);if(new Set(k).size<k.length)krockK++});
 t.omgangar=L.gruppschema(t,t.grupper);const seen=new Set();t.omgangar.forEach(o=>{const i=o.matcher.flatMap(m=>[m.lag1,m.lag2]);assert(new Set(i).size===i.length);assert(new Set(o.matcher.map(m=>m.bana)).size===o.matcher.length);o.matcher.forEach(m=>{const k=[m.lag1,m.lag2].sort().join();assert(!seen.has(k));seen.add(k);spela(m)})});
 assert.strictEqual(seen.size,z.reduce((s,x)=>s+x*(x-1)/2,0));assert(L.grundspelKlart(t));
 let kvar=n;while(kvar>=2&&t.spVal.length<4){const a=2+Math.floor(Math.random()*(kvar-1));t.spVal.push({namn:'S'+t.spVal.length,antal:a,brons:Math.random()<.5});kvar-=a}
 const ord=L.kvalordning(t);t.slutspel=L.skapaSlutspel(t);assert.strictEqual(L.andratUnderlag(t).length,0);let st=0;
 t.slutspel.tavlor.forEach((tv,ti)=>{const a=t.spVal[ti].antal,ids=tv.platser.filter(Boolean);assert(ids.length===a&&ids.every(i=>ord.slice(st,st+a).some(r=>r.lag.id===i)));st+=a;
  const gr=i=>t.grupper.find(x=>x.lag.includes(i)).namn;
  if(g>=4&&ti===0&&a>=4&&a<=2*g){N++;tv.ronder[0].forEach((_,i)=>{const x=tv.platser[2*i],y=tv.platser[2*i+1];if(x&&y&&gr(x)===gr(y))krock1++})}
  for(let r=0;r<tv.ronder.length;r++)L.raknaTavla(tv,t).ronder[r].forEach(l=>{assert(l.lag1||l.lag2);if(!l.frilott){assert(l.lag1&&l.lag2);spela(l.m)}});
  if(tv.brons)spela(tv.brons);const R=L.slutresultat(tv,t);assert.strictEqual(new Set(R.map(x=>x[1])).size,a);assert.strictEqual(R.length,a)})
}
console.log('gruppspel+slutspel ok; samma grupp i första slutspelsmatchen',krock1,'av',N,'klubbkrock grupper',krockK);
assert.deepStrictEqual(L.tradordning(8),[1,8,4,5,2,7,3,6]);
// inbördes: tre lag lika på vinster och diff, avgörs inbördes
const M=(a,b,p,q)=>({lag1:a,lag2:b,p1:p,p2:q,grupp:'A'});
const g=(ms,n=4)=>{const t=mk(n);t.grupper=[{namn:'A',lag:t.lag.map(l=>l.id)}];t.omgangar=[{matcher:ms}];return L.gruppStallning(t)[0].rader.map(r=>r.lag.id+(r.lottad?'*':''))};
// L0,L1 lika 2 vinster diff +5; L1 slog L0
console.log(g([M('L0','L1',10,13),M('L0','L2',13,9),M('L0','L3',13,9),M('L1','L2',13,11),M('L1','L3',13,13-0),M('L2','L3',13,12)]));
assert.deepStrictEqual(g([M('L1','L0',13,10),M('L0','L2',13,9),M('L0','L3',13,9),M('L1','L2',13,9),M('L3','L1',13,11),M('L2','L3',13,8)]).slice(0,2),['L1','L0']);
// tre lika: L0>L1 13-10, L1>L2 13-9, L2>L0 13-12; mot L3 så att totala diffen blir lika
assert.deepStrictEqual(g([M('L0','L1',13,10),M('L1','L2',13,9),M('L2','L0',13,12),M('L0','L3',13,8),M('L1','L3',13,7),M('L2','L3',13,3)]),['L0','L1','L2','L3']);
// ändrat underlag
const t=mk(8);t.lag.forEach((l,i)=>l.lott=i<4?i/100:.5+i/100);t.grupper=[{namn:'A',lag:['L0','L1','L2','L3']},{namn:'B',lag:['L4','L5','L6','L7']}];t.omgangar=L.gruppschema(t,t.grupper);t.omgangar.forEach(o=>o.matcher.forEach(m=>{const a=+m.lag1.slice(1),b=+m.lag2.slice(1);m.p1=a<b?13:5;m.p2=a<b?5:13}));
t.spVal=[{namn:'A',antal:4}];t.slutspel=L.skapaSlutspel(t);const m=t.omgangar.flatMap(o=>o.matcher).find(m=>[m.lag1,m.lag2].sort().join()==='L1,L2');[m.p1,m.p2]=[m.p2,m.p1];
let d=L.andratUnderlag(t);assert(d.length===1&&d[0].gammal==='L1'&&d[0].ny==='L2');L.raknaTavla(t.slutspel.tavlor[0],t).ronder[0].forEach(l=>{l.m.p1=13;l.m.p2=1});t.slutspel.tavlor[0].ronder[1][0].p1=13;t.slutspel.tavlor[0].ronder[1][0].p2=2;
assert.strictEqual(L.bytUnderlag(t,d).length,2);assert(!t.slutspel.tavlor[0].platser.includes('L1')&&t.slutspel.tavlor[0].platser.includes('L2'));assert.strictEqual(L.andratUnderlag(t).length,0);
console.log('allt ok');
