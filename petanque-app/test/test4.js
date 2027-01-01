const L=require('./test-lib.js'),assert=require('assert');
const mk=(n,form)=>({form,forstaBana:1,banorPerPool:2,undvikKlubb:true,antalOmgangar:1,omgangar:[],grupper:[],pooler:[],spVal:[],slutspel:null,lag:[...Array(n)].map((_,i)=>({id:'L'+i,namn:'L'+i,spelare:[{namn:'För Efter'+i,licens:''+i,klubb:'K'+i%8}],lott:Math.random(),seedad:i<2?i+1:0}))});
const spela=m=>{const w=Math.random()<.5,p=Math.floor(Math.random()*13);m.p1=w?13:p;m.p2=w?p:13};
const spelaAllt=t=>{for(let g=0;g<40;g++){const q=L.allaSpelmatcher(t).filter(l=>l.spelbar&&l.lag1&&l.lag2&&l.lag1!==L.VAKANT&&l.lag2!==L.VAKANT&&!(l.m.p1!==null));if(!q.length)return;q.forEach(l=>{if(Math.random()<.7)spela(l.m)})}};
let same=0,S=0,cirk=0,C=0,klk=0,K=0;
for(let q=0;q<3000;q++){const form=['pool','cirkel','mayo'][q%3],n=5+Math.floor(Math.random()*36),{min,max}=L.poolgranser(n),a=min+Math.floor(Math.random()*(Math.min(max,min+3)-min+1));
 const t=mk(n,form);t.pooler=L.lottaPooler(t,a);L.numrera(t);assert(t.lag.every(l=>l.nr));assert.strictEqual(new Set(t.pooler.flatMap(p=>p.platser).filter(Boolean)).size,n);
 const ord=L.pekarordning(t);assert.strictEqual(ord.length,n,form+n+'/'+a);
 const nA=ord.filter(r=>r.gruppplats<=2).length;t.spVal=[{namn:'A',antal:nA,brons:q%2}];if(n-nA>=2)t.spVal.push({namn:'B',antal:n-nA});
 t.slutspel=L.skapaSlutspel(t);
 const tv=t.slutspel.tavlor[0];
 spelaAllt(t);assert(L.grundspelKlart(t));const pl=L.raknaPooler(t).flatMap(p=>p.placeringar).filter(x=>x!==L.VAKANT);assert.strictEqual(new Set(pl).size,n);assert(!pl.includes(null));
 if(a>=4)for(const l of L.raknaTavla(tv,t).ronder[0])if(!l.frilott){S++;const f=id=>t.pooler.findIndex(p=>p.platser.includes(id));if(f(l.lag1)===f(l.lag2)){if(form==='cirkel')cirk++;else same++}}
 t.slutspel.tavlor.forEach((tv,i)=>{const R=L.slutresultat(tv,t);assert.strictEqual(R.length,t.spVal[i].antal);assert.strictEqual(new Set(R.map(x=>x[1])).size,R.length)});
}
console.log('pooler ok. samma pool i första A-matchen: pool/mayo',same,'cirkel',cirk,'av',S);
for(let q=0;q<1500;q++){const n=4+Math.floor(Math.random()*37),t=mk(n,'direkt');t.forlorareUt=q%4===0;const z=L.lottaOmgang(t);t.omgangar=[z.omgang];L.numrera(t);t.slutspel=L.skapaSlutspel(t);
 assert.strictEqual(t.slutspel.tavlor[0].platser.filter(Boolean).length,Math.ceil(n/2));spelaAllt(t);
 const R=t.slutspel.tavlor.map(tv=>L.slutresultat(tv,t));if(t.forlorareUt)assert.strictEqual(R[0].length,Math.ceil(n/2));else{assert.strictEqual(R[0].length+R[1].length,n);
  // Alla får minst två matcher. Undantag: laget som stod över och förlorar direkt i finalen
  const spelat={};L.allaSpelmatcher(t).forEach(l=>{if(l.m.p1!==null)[l.lag1,l.lag2].forEach(id=>{spelat[id]=(spelat[id]||0)+1})});
  t.lag.forEach(l=>assert(spelat[l.id]>=2||(R[0][1][1]===l.id),n+' lag: '+l.id+' spelade '+spelat[l.id]))}assert.strictEqual(new Set(R.flat().map(x=>x[1])).size,R.flat().length)}
console.log('direkt ok');
// Cirkelpool: vinnaren i förlorarmatchen pool 1 går till skiljematch i pool 2
let t=mk(8,'cirkel');t.lag.forEach(l=>l.seedad=0);t.pooler=L.lottaPooler(t,2);t.pooler[0].platser=['L0','L1','L2','L3'];t.pooler[1].platser=['L4','L5','L6','L7'];
t.pooler.forEach(p=>[0,1,2,3].forEach(i=>{p.matcher[i].p1=13;p.matcher[i].p2=5}));
let r=L.raknaPooler(t);assert.deepStrictEqual([r[1].matcher[4].lag1,r[1].matcher[4].lag2],['L6','L1']);assert.deepStrictEqual([r[0].matcher[4].lag1,r[0].matcher[4].lag2],['L2','L5']);
t.form='pool';r=L.raknaPooler(t);assert.deepStrictEqual([r[0].matcher[4].lag1,r[0].matcher[4].lag2],['L2','L1']);
t.pooler.forEach(p=>{p.matcher[4].p1=13;p.matcher[4].p2=1});assert.deepStrictEqual(L.raknaPooler(t)[0].placeringar,['L0','L2','L1','L3']);
// Rättelse: byt vinnare i pool 1 match 1 => vinnar-, förlorar-, ev. skiljematch
t.spVal=[{namn:'A',antal:4}];t.slutspel=L.skapaSlutspel(t);let b=L.berordaMatcher(t,p=>{const m=p.pooler[0].matcher[0];m.p1=2;m.p2=13},t.pooler[0].matcher[0].id);assert.deepStrictEqual(b.map(x=>x.namn),['Pool 1, vinnarna','Pool 1, förlorarna','Pool 1, skiljematch']);
b=L.berordaMatcher(t,p=>{p.pooler[0].matcher[0].p2=9},'');assert.strictEqual(b.length,0);
L.raknaTavla(t.slutspel.tavlor[0],t).ronder[0].forEach(l=>spela(l.m));spela(t.slutspel.tavlor[0].ronder[1][0]);
console.log(L.sbfText(t,t.slutspel.tavlor[0],5).split('\r\n').slice(0,4));assert.deepStrictEqual([...L.tillWindows1252('Åö')],[197,246]);
console.log('allt ok');
