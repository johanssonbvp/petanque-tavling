// Mixade lag ska lottas fritt; lag från samma klubb hålls isär
const L=require('./test-lib.js');let mix=0,ren=0,N=4000;
for(let q=0;q<N;q++){const K=['A','A','B','C','D','E','F','G'];const t={form:'monrad',antalOmgangar:5,forstaBana:1,undvikKlubb:true,omgangar:[],pooler:[],grupper:[],lag:K.map((k,i)=>({id:''+i,lott:Math.random(),spelare:i>=6?[{namn:'x',klubb:'Z'},{namn:'y',klubb:k}]:[{namn:'x',klubb:k},{namn:'y',klubb:k}]}))};
const m=L.lottaOmgang(t).omgang.matcher,mot=(a,b)=>m.some(x=>[x.lag1,x.lag2].sort().join()===[a,b].sort().join());if(mot('0','1'))ren++;if(mot('6','7'))mix++}
console.log('samma klubb möts',ren,'| två mixade lag med gemensam klubb möts',(100*mix/N).toFixed(1)+'% (helt fri lottning, cirka 14–17%)');
