const fs=require('fs');
const SY=fs.readdirSync('r').filter(f=>f.endsWith('.json')).map(f=>f.replace('.json','')).filter(s=>s!=='VIX');
const nyD=t=>new Date(t*1000).toLocaleDateString('en-CA',{timeZone:'America/New_York'});
const nyHM=t=>{const s=new Date(t*1000).toLocaleTimeString('en-GB',{timeZone:'America/New_York',hour:'2-digit',minute:'2-digit'});return s};
const D={};
for(const s of SY.concat('VIX')){const j=JSON.parse(fs.readFileSync('r/'+s+'.json'));const days={};(j.m5||[]).forEach(b=>{const d=nyD(b[0]);(days[d]=days[d]||[]).push({t:b[0],o:b[1],h:b[2],l:b[3],c:b[4],v:b[5]})});
  const d1=j.d1.map(b=>({d:nyD(b[0]),o:b[1],h:b[2],l:b[3],c:b[4]}));D[s]={days,d1}}
const DAYS=Object.keys(D.SPY.days).sort();
function dctx(s,d){const a=D[s].d1,i=a.findIndex(x=>x.d===d);if(i<15)return null;const prev=a[i-1];let tr=0;for(let k=i-14;k<i;k++){const x=a[k],p=a[k-1];tr+=Math.max(x.h-x.l,Math.abs(x.h-p.c),Math.abs(x.l-p.c))}return{pc:prev.c,atr:tr/14}}
const SLIP=0.0005;
// one trade on symbol s day d with params
function trade(s,d,P){const b=D[s].days[d];if(!b||b.length<40)return null;const cx=dctx(s,d);if(!cx)return null;
  const k=P.or/5;let orh=-1e9,orl=1e9;for(let i=0;i<k;i++){orh=Math.max(orh,b[i].h);orl=Math.min(orl,b[i].l)}
  let pv=0,vv=0;const vw=[];b.forEach(x=>{const tp=(x.h+x.l+x.c)/3;pv+=tp*x.v;vv+=x.v;vw.push(vv?pv/vv:x.c)});
  for(let i=k;i<b.length-2;i++){if(nyHM(b[i].t)>=P.cut)break;const x=b[i];
    if(x.c>orh&&x.c>vw[i]&&(P.gap==null||(b[0].o/cx.pc-1)*100>=-99)){
      const e=x.c*(1+SLIP);let stop=P.stop==='orl'?orl:P.stop==='mid'?(orh+orl)/2:e-P.stopA*cx.atr;if(stop>=e)stop=e-0.3*cx.atr;
      const R=e-stop;if(R/e>P.maxR)return null;let hi=x.c,ex=null,why='';
      for(let j=i+1;j<b.length;j++){const y=b[j];
        if(y.l<=stop){ex=Math.min(y.o,stop);why='stop';break}
        if(P.tgt&&y.h>=e+P.tgt*R){ex=e+P.tgt*R;why='objectif';break}
        hi=Math.max(hi,y.h);
        if(P.trail)stop=Math.max(stop,hi-P.trail*cx.atr);
        if(P.be&&hi>=e+R)stop=Math.max(stop,e);
        if(P.vwx&&y.c<vw[j]){ex=y.c;why='sous VWAP';break}}
      if(ex==null){ex=b.at(-1).c;why='clôture'}
      ex*=1-SLIP;return{s,d,at:nyHM(x.t),e,ex,pct:(ex/e-1)*100,r:(ex-e)/R,why,score:(x.c-b[0].o)/cx.atr}}}
  return null}
function st(a){const n=a.length,w=a.filter(x=>x.pct>0);const tot=a.reduce((p,x)=>p+x.pct,0);let eq=0,pk=0,dd=0;a.forEach(x=>{eq+=x.pct;pk=Math.max(pk,eq);dd=Math.min(dd,eq-pk)});
  return `n=${n} win=${n?(w.length/n*100).toFixed(0):0}% moy=${n?(tot/n).toFixed(2):0}% tot=${tot.toFixed(1)}% maxDD=${dd.toFixed(1)}% avgR=${n?(a.reduce((p,x)=>p+x.r,0)/n).toFixed(2):0}`}
module.exports={D,DAYS,trade,st,dctx,nyHM,SY};
if(require.main===module){
 const V={
  'ORB15 stop ORL fixe1.5R':{or:15,stop:'orl',tgt:1.5,cut:'12:00',maxR:.05},
  'ORB15 stop ORL clôture':{or:15,stop:'orl',cut:'12:00',maxR:.05},
  'ORB15 stop ORL trail1ATR':{or:15,stop:'orl',trail:1,cut:'12:00',maxR:.05},
  'ORB15 mid trail0.75':{or:15,stop:'mid',trail:.75,cut:'12:00',maxR:.05},
  'ORB15 mid trail1 be':{or:15,stop:'mid',trail:1,be:1,cut:'12:00',maxR:.05},
  'ORB30 ORL trail1':{or:30,stop:'orl',trail:1,cut:'12:00',maxR:.06},
  'ORB15 ORL vwapexit':{or:15,stop:'orl',vwx:1,cut:'12:00',maxR:.05},
  'ORB5 ORL trail1':{or:5,stop:'orl',trail:1,cut:'11:00',maxR:.05},
 };
 for(const[nm,P]of Object.entries(V)){
  const all=[];for(const d of DAYS)for(const s of SY){const t=trade(s,d,P);if(t)all.push(t)}
  // 1 par jour : le plus fort score parmi ceux déclenchés avant 10:30 ; sinon premier
  const one=[];for(const d of DAYS){const c=all.filter(t=>t.d===d);if(!c.length)continue;c.sort((a,b)=>b.score-a.score);one.push(c[0])}
  const mu=all.find(t=>t.s==='MU'&&t.d==='2026-12-09'),sq=all.find(t=>t.s==='SQQQ'&&t.d==='2026-12-10');
  console.log(nm,'\n  tous   ',st(all),'\n  1/jour ',st(one),' jours',one.length,'/',DAYS.length,'\n  MU 9déc',mu&&`${mu.at} ${mu.pct.toFixed(1)}% ${mu.why}`,'| SQQQ 10déc',sq&&`${sq.at} ${sq.pct.toFixed(1)}% ${sq.why}`)}
}
