const {D,DAYS,st,dctx,nyHM,SY}=require('./lab.js');const {vwap}=require('./lab3.js');
const SLIP=0.0005,INV=new Set(['SQQQ','SOXS','SPXS']);
function day(d,P){const sp=D.SPY.days[d],spv=vwap(sp);const out=[];
  for(const s of SY){const b=D[s].days[d];if(!b||b.length<70)continue;const cx=dctx(s,d);if(!cx)continue;
    const i=b.findIndex(x=>nyHM(x.t)>=P.T);if(i<1)continue;const vw=vwap(b),x=b[i];
    const above=b.slice(0,i+1).filter((y,j)=>y.c>vw[j]).length/(i+1);
    const sO=(x.c-b[0].o)/cx.atr,sP=(x.c-cx.pc)/cx.atr,sc=P.sc==='pc'?sP:P.sc==='both'?Math.min(sO+0.3,sP):sO;
    const spUp=sp[i].c>spv[i];if(P.mkt&&s!=='SPY'&&(INV.has(s)?spUp:!spUp))continue;
    if(sc<P.min||above<P.above||x.c<=vw[i])continue;
    const e=x.c*(1+SLIP);let stop=vw[i]-0.1*cx.atr;const R=e-stop;if(R<=0||R/e>P.maxR)continue;
    let hi=x.c,ex=null,why='';
    for(let j=i+1;j<b.length;j++){const y=b[j];if(y.l<=stop){ex=Math.min(y.o,stop);why='stop';break}
      hi=Math.max(hi,y.h);if(P.trail)stop=Math.max(stop,hi-P.trail*cx.atr)}
    if(ex==null){ex=b.at(-1).c;why='clôture'}ex*=1-SLIP;
    out.push({s,d,at:nyHM(x.t),pct:(ex/e-1)*100,r:(ex-e)/R,why,sc})}
  return out.sort((a,b)=>b.sc-a.sc)}
module.exports={day};
if(require.main===module){
const H1=DAYS.slice(0,30),H2=DAYS.slice(30);
for(const sc of ['open','pc','both'])for(const T of ['10:00','10:30','11:00','11:30','12:00'])for(const min of [.3,.5])for(const above of [.5,.7])for(const trail of [0,.75]){
  const P={sc,T,min,above,mkt:1,maxR:.05,trail};const one=[];for(const d of DAYS){const c=day(d,P);if(c[0])one.push(c[0])}
  const a=one.filter(t=>H1.includes(t.d)),b=one.filter(t=>H2.includes(t.d));
  const f=(s,d)=>{const t=one.find(t=>t.s===s&&t.d===d);return t?`${t.pct.toFixed(1)}`:'—'};
  const m=x=>x.length?(x.reduce((p,y)=>p+y.pct,0)).toFixed(1):'0';
  console.log(`${sc} ${T} min${min} ab${above} tr${trail}`.padEnd(30),st(one),'| H1',m(a),'H2',m(b),'| MU9',f('MU','2026-12-09'),'SQQQ10',f('SQQQ','2026-12-10'))}}
