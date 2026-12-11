const {D,DAYS,st,dctx,nyHM,SY}=require('./lab.js');
const SLIP=0.0005,INV=new Set(['SQQQ','SOXS','SPXS']);
function vwap(b){let pv=0,vv=0;return b.map(x=>{pv+=(x.h+x.l+x.c)/3*x.v;vv+=x.v;return vv?pv/vv:x.c})}
// À l'heure T : candidats en tendance ; on achète le plus fort (score = gain depuis ouverture / ATR quotidien)
function day(d,P,only){const sp=D.SPY.days[d],spv=vwap(sp);const out=[];
  for(const s of (only||SY)){const b=D[s].days[d];if(!b||b.length<70)continue;const cx=dctx(s,d);if(!cx)continue;
    const i=b.findIndex(x=>nyHM(x.t)>=P.T);if(i<1)continue;const vw=vwap(b),x=b[i];
    const above=b.slice(0,i+1).filter((y,j)=>y.c>vw[j]).length/(i+1);
    const sc=(x.c-b[0].o)/cx.atr, scPC=(x.c-cx.pc)/cx.atr;
    const spUp=sp[i].c>spv[i];if(P.mkt&&s!=='SPY'&&(INV.has(s)?spUp:!spUp))continue;
    if(sc<P.min||above<P.above||x.c<=vw[i])continue;
    const e=x.c*(1+SLIP);let lo=Math.min(...b.slice(0,i+1).map(y=>y.l));
    let stop=P.stop==='vwap'?vw[i]-0.1*cx.atr:P.stop==='low'?lo:e-P.stop*cx.atr;const R=e-stop;if(R<=0||R/e>P.maxR)continue;
    let hi=x.c,ex=null,why='';
    for(let j=i+1;j<b.length;j++){const y=b[j];if(y.l<=stop){ex=Math.min(y.o,stop);why='stop';break}
      if(P.exitT&&nyHM(y.t)>=P.exitT){ex=y.c;why='heure';break}
      hi=Math.max(hi,y.h);if(P.trail)stop=Math.max(stop,hi-P.trail*cx.atr);if(P.vwt)stop=Math.max(stop,vw[j]-0.1*cx.atr)}
    if(ex==null){ex=b.at(-1).c;why='clôture'}ex*=1-SLIP;
    out.push({s,d,at:nyHM(x.t),pct:(ex/e-1)*100,r:(ex-e)/R,why,sc,scPC})}
  return out.sort((a,b)=>b.sc-a.sc)}
module.exports={day,vwap};
if(require.main===module){
const V=[];for(const T of ['10:00','10:30','11:00','12:00'])for(const min of [.3,.5,.8])for(const ex of ['trail','vwt','close'])V.push({T,min,above:.7,mkt:1,stop:'vwap',maxR:.05,trail:ex==='trail'?.75:0,vwt:ex==='vwt'?1:0,nm:`${T} min${min} ${ex}`});
const res=[];for(const P of V){const all=[],one=[];for(const d of DAYS){const c=day(d,P);all.push(...c);if(c[0])one.push(c[0])}
  const f=(s,d)=>{const t=all.find(t=>t.s===s&&t.d===d);return t?`${t.at} ${t.pct.toFixed(1)}%`:'—'};
  console.log(P.nm.padEnd(22),'tous',st(all),'| 1/jour',st(one),'| MU9',f('MU','2026-12-09'),'SQQQ10',f('SQQQ','2026-12-10'))}}
