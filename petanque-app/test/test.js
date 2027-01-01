const L=require('./test-lib.js'),fs=require('fs'),assert=require('assert');
const U=__dirname+'/';
const a=L.lasAnmalningar(L.avkodaText(fs.readFileSync(U+'Deltagarlista.csv')));
const r=L.lasRanking(L.avkodaText(fs.readFileSync(U+'Ranking.csv')));
assert(a.lag.length===24&&!a.fel.length&&r.antal===32&&!r.fel.length); assert(a.lag[0].spelare[0].namn==='Alva Asplid'); assert(a.lag.every(l=>l.telefon&&l.spelare.length===2));
console.log('import ok; bäst lagranking',Math.max(...a.lag.map(l=>L.lagranking(l,r.ranking))));
const x=L.lasAnmalningar('A;B;1;X;C;D;2;X;E;F;3;X\nA;B;;X;C;D;;X;E;F;;X;;070-123 45\nG;H;9;Y;;0701234567\n;;;');
assert.deepStrictEqual(x.lag.map(l=>l.spelare.length),[3,3,1]);assert(x.lag[2].telefon==='0701234567');
// parning mot uttömmande sökning
function brute(n,k){const f=l=>{if(!l.length)return 0;const[a,...q]=l;let b=Infinity;q.forEach((y,i)=>{b=Math.min(b,k(a,y)+f(q.filter((_,j)=>j!==i)))});return b};return f([...Array(n).keys()])}
for(let t=0;t<400;t++){const n=2*(1+t%4),K={};const k=(a,b)=>K[a+','+b]??=Math.floor(Math.random()*1e4)*(Math.random()<.2?1e5:1);const p=L.basttParning(n,k);assert(p.length===n/2);assert.strictEqual(p.reduce((s,[a,b])=>s+k(a,b),0),brute(n,k))}
console.log('parning optimal ok');
const mk=(n,form,R,o={})=>({form,antalOmgangar:R,forstaBana:1,vakantRegel:o.v||'ingen',undvikKlubb:true,grupper:[],pooler:[],ommoteSista:!!o.f,omgangar:[],lag:[...Array(n)].map((_,i)=>({id:'L'+i,namn:'L'+i,telefon:'',spelare:[{namn:'x',licens:'',klubb:'K'+i%8}],lott:Math.random(),seedad:i<4&&n>=12}))});
let tot=0,om=0,fria=0,klubb=0,maxt=0;
for(const form of['monrad','swiss'])for(const n of[7,8,12,13,16,23,24,31,32])for(const R of[4,5,6]){if(R>=n)continue;for(let q=0;q<25;q++){
 const t=mk(n,form,R,{v:q%2?'lagst':'ingen'}),s=t.lag.map(()=>Math.random()*2);const met=new Set(),bye={};
 for(let o=0;o<R;o++){const t0=Date.now();const {omgang,ommoten}=L.lottaOmgang(t);maxt=Math.max(maxt,Date.now()-t0);t.omgangar.push(omgang);
  const ids=omgang.matcher.flatMap(m=>[m.lag1,m.lag2]).filter(Boolean);assert(new Set(ids).size===n&&ids.length===n);
  const b=omgang.matcher.filter(m=>m.bana).map(m=>m.bana);assert(new Set(b).size===b.length&&Math.max(...b)===b.length);
  let rep=0;for(const m of omgang.matcher){if(!m.lag2){assert(!bye[m.lag1]);bye[m.lag1]=1;continue}const k=[m.lag1,m.lag2].sort().join();if(met.has(k))rep++;met.add(k);
   if(o===0&&n>=12){const i=+m.lag1.slice(1),j=+m.lag2.slice(1);assert(!(i<4&&j<4));if(i%8===j%8)klubb++}
   const w=Math.random()<1/(1+Math.exp(3*(s[+m.lag2.slice(1)]-s[+m.lag1.slice(1)])));const p=Math.floor(Math.random()*13);m.p1=w?13:p;m.p2=w?p:13}
  assert.strictEqual(rep,ommoten);om+=rep}
 const S=L.raknaStallning(t);assert(S.length===n&&S.every((r,i)=>r.plats===i+1));assert(S.reduce((a,r)=>a+r.vinster,0)===Math.ceil(n/2)*R);tot++;}}
console.log('tävlingar',tot,'upprepade möten',om,'klubbkrockar',klubb,'längsta lottning ms',maxt);
// Handräknat: Swiss 4 lag, 2 omgångar + Monrad tidigare ställning
const M=(a,b,p,q)=>({lag1:a,lag2:b,p1:p,p2:q,bana:1});
let t=mk(4,'swiss',2);t.omgangar=[{matcher:[M('L0','L1',13,5),M('L2','L3',13,10)]},{matcher:[M('L0','L2',13,12),M('L1','L3',13,0)]}];
let S=Object.fromEntries(L.raknaStallning(t).map(r=>[r.lag.id,[r.plats,r.vinster,r.bhn,r.fbhn,r.diff]]));
assert.deepStrictEqual(S,{L0:[1,2,2,4,9],L1:[2,1,2,4,5],L2:[3,1,2,4,2],L3:[4,0,2,4,-16]});
// Vakant: 3 lag
t=mk(3,'swiss',1,{v:'lagst'});t.omgangar=[{matcher:[M('L0','L1',13,5),M('L2',null,13,7)]},{matcher:[M('L0','L2',13,5),M('L1',null,13,7)]}];
S=Object.fromEntries(L.raknaStallning(t).map(r=>[r.lag.id,[r.vinster,r.bhn,r.diff]]));console.log('vakant lägst',S);
t.vakantRegel='ingen';S=Object.fromEntries(L.raknaStallning(t).map(r=>[r.lag.id,[r.vinster,r.bhn]]));assert.deepStrictEqual(S,{L0:[2,2],L1:[1,2],L2:[1,2]});
// Monrad: samma vinster+diff -> omgången före avgör
t=mk(4,'monrad',2);t.omgangar=[{matcher:[M('L0','L1',13,3),M('L2','L3',13,8)]},{matcher:[M('L1','L2',13,8),M('L3','L0',13,8)]}];
// L0 +10-5=5, L1 -10+5=-5, L2 +5-5=0, L3 -5+5=0 : L2 före L3 pga omg 1
assert.deepStrictEqual(L.raknaStallning(t).map(r=>r.lag.id),['L0','L2','L3','L1']);
// ingen möjlighet: 4 lag 4 omgångar => ska ge 2 ommöten i omgång 4, aldrig krascha
t=mk(4,'monrad',4);let sista;for(let o=0;o<4;o++){const z=L.lottaOmgang(t);z.omgang.matcher.forEach(m=>{m.p1=13;m.p2=5});t.omgangar.push(z.omgang);sista=z.ommoten}assert.strictEqual(sista,2);
console.log('allt ok');
