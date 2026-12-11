const {D,DAYS,st,dctx,nyHM,SY}=require('./lab.js');
const SLIP=0.0005;const INV=new Set(['SQQQ','SOXS','SPXS']);
function rvol(s,d,k){const ds=Object.keys(D[s].days).sort(),i=ds.indexOf(d);if(i<5)return null;const f=x=>D[s].days[x].slice(0,k).reduce((p,y)=>p+y.v,0);let a=0,n=0;for(let j=Math.max(0,i-14);j<i;j++){a+=f(ds[j]);n++}return a?f(d)/(a/n):null}
function vwap(b){let pv=0,vv=0;return b.map(x=>{pv+=(x.h+x.l+x.c)/3*x.v;vv+=x.v;return vv?pv/vv:x.c})}
const SPYV={};for(const d of DAYS)SPYV[d]=vwap(D.SPY.days[d]);
function trade(s,d,P){const b=D[s].days[d];if(!b||b.length<40)return null;const cx=dctx(s,d);if(!cx)return null;const k=P.or/5;
  let orh=-1e9,orl=1e9;for(let i=0;i<k;i++){orh=Math.max(orh,b[i].h);orl=Math.min(orl,b[i].l)}
  const rv=rvol(s,d,k);if(P.rv&&(rv==null||rv<P.rv))return null;
  const vw=vwap(b),sp=D.SPY.days[d];
  for(let i=k;i<b.length-2;i++){if(nyHM(b[i].t)>=P.cut)break;const x=b[i];
    if(P.mkt&&s!=='SPY'){const spOK=sp[i]&&sp[i].c>SPYV[d][i];if(INV.has(s)?spOK:!spOK)continue}
    if(x.c>orh&&x.c>vw[i]){const e=x.c*(1+SLIP);let stop=P.stop==='orl'?orl:P.stop==='mid'?(orh+orl)/2:e-P.stopA*cx.atr;
      const R=e-stop;if(R<=0||R/e>P.maxR)return null;let hi=x.c,ex=null,why='';
      for(let j=i+1;j<b.length;j++){const y=b[j];
        if(y.l<=stop){ex=Math.min(y.o,stop);why='stop';break}
        if(P.tgt&&y.h>=e+P.tgt*R){ex=e+P.tgt*R;why='objectif';break}
        hi=Math.max(hi,y.h);if(P.trail)stop=Math.max(stop,hi-P.trail*cx.atr);if(P.be&&hi>=e+R)stop=Math.max(stop,e)}
      if(ex==null){ex=b.at(-1).c;why='clôture'}ex*=1-SLIP;
      return{s,d,at:nyHM(x.t),e,ex,pct:(ex/e-1)*100,r:(ex-e)/R,why,rv}}}return null}
module.exports={trade,rvol};
if(require.main===module){
const base={or:15,stop:'orl',cut:'11:30',maxR:.06};
const V={
 'base':{...base,trail:1},
 'rv1.5':{...base,trail:1,rv:1.5},'rv2':{...base,trail:1,rv:2},'rv2.5':{...base,trail:1,rv:2.5},
 'mkt':{...base,trail:1,mkt:1},'mkt rv1.5':{...base,trail:1,mkt:1,rv:1.5},'mkt rv2':{...base,trail:1,mkt:1,rv:2},
 'mkt rv1.5 clôture':{...base,mkt:1,rv:1.5},'mkt rv1.5 3R':{...base,mkt:1,rv:1.5,tgt:3},'mkt rv1.5 trail.5':{...base,mkt:1,rv:1.5,trail:.5},
 'OR5 mkt rv2':{...base,or:5,trail:1,mkt:1,rv:2},'OR30 mkt rv1.5':{...base,or:30,trail:1,mkt:1,rv:1.5},
};
for(const[nm,P]of Object.entries(V)){const all=[];for(const d of DAYS)for(const s of SY){const t=trade(s,d,P);if(t)all.push(t)}
  const one=[];for(const d of DAYS){const c=all.filter(t=>t.d===d).sort((a,b)=>b.rv-a.rv);if(c.length)one.push(c[0])}
  const f=(s,d)=>{const t=all.find(t=>t.s===s&&t.d===d);return t?`${t.at} ${t.pct.toFixed(1)}%`:'—'};
  console.log(nm.padEnd(20),'tous',st(all),'\n'.padEnd(22),'1/jour',st(one),'jours',one.length,'| MU9',f('MU','2026-12-09'),'SQQQ10',f('SQQQ','2026-12-10'))}}
