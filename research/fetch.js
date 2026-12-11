// Télécharge les données brutes pour la recherche (5 min sur 60 jours + quotidien sur 1 an).
const fs = require('fs');
const SYMS = 'MU,NVDA,AMD,AVGO,AAPL,MSFT,TSLA,META,AMZN,GOOGL,SMCI,PLTR,INTC,ARM,JPM,XOM,LLY,NFLX,SOXS,SOXL,SQQQ,TQQQ,SPXS,SPXL,SPY,QQQ,SMH,XLF,XLE,IWM,^VIX'.split(',');
async function get(sym, iv, rg) {
  for (const host of ['query1', 'query2']) {
    try {
      const r = await fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(sym)}?interval=${iv}&range=${rg}`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!r.ok) continue;
      const res = (await r.json()).chart.result[0], q = res.indicators.quote[0];
      return res.timestamp.map((t, i) => [t, q.open[i], q.high[i], q.low[i], q.close[i], q.volume[i] || 0]).filter(b => b[1] != null && b[4] != null);
    } catch (e) {}
  }
  return null;
}
(async () => {
  fs.mkdirSync('out', { recursive: true });
  for (const s of SYMS) {
    const m5 = await get(s, '5m', '60d'), d1 = await get(s, '1d', '1y');
    fs.writeFileSync(`out/${s.replace('^', '')}.json`, JSON.stringify({ m5, d1 }));
    console.log(s, m5 && m5.length, d1 && d1.length);
  }
})();
