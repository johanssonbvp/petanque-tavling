const L=require('./test-lib.js'),A=require('assert');
for(const fri of[false,true])for(const n of[2,3,5,6,7,8,12,13,16,24]){const c={},N=4000;let bye=0;for(let q=0;q<N;q++){
 const tv=L.skapaTavla({namn:'A'},[...Array(n)].map((_,i)=>({lag:{id:i+1}})),fri),S=tv.platser.length,p=x=>tv.platser.indexOf(x);A.strictEqual(tv.platser.filter(Boolean).length,n);
 A((p(1)<S/2)!==(p(2)<S/2)||n<2,'1 och 2 på samma halva');
 // de högst placerade går direkt vidare
 for(let i=1;i<=n;i++)A.strictEqual(tv.platser[p(i)^1]===null,i<=S-n,`fri ${n} ${i}`);
 if(n>=4){const m=[2,3,4].find(x=>(p(x)<S/2)===(p(1)<S/2)&&Math.floor(p(x)/(S/4))!==Math.floor(p(1)/(S/4)));c[m]=(c[m]||0)+1}}
 console.log(fri?'friare':'strikt',n,'lag, 1:ans semifinalmotståndare av topp 4:',c)}
