// Récupère les barres d'une minute de la séance du jour (Yahoo Finance) pour que l'appli les ait dès son ouverture.
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const lists = [...html.matchAll(/\['([A-Z.]+)'(?:,'[A-Z.]+')*\]/g)].map(m => m[0].match(/[A-Z.]+/g)).flat();
const extra = fs.existsSync(path.join(__dirname, 'symbols.txt')) ? fs.readFileSync(path.join(__dirname, 'symbols.txt'), 'utf8').split(/\s+/).filter(Boolean) : [];
const etfs = [...html.matchAll(/\b([A-Z]{2,4}):\['/g)].map(m => m[1]);
let syms = [...new Set([...lists, ...etfs, ...extra, 'SPY', 'QQQ'])].filter(s => /^[A-Z.]{1,6}$/.test(s));
// Titres actifs du jour (Yahoo) : capte automatiquement les nouveaux titres et ceux qui bougent beaucoup
async function hot() {
  const add = [];
  for (const id of ['most_actives', 'day_gainers', 'day_losers']) {
    try {
      const r = await fetch(`https://query1.finance.yahoo.com/v1/finance/screener/predefined/saved?scrIds=${id}&count=40`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!r.ok) continue;
      const q = (await r.json()).finance.result[0].quotes || [];
      q.filter(x => x.quoteType === 'EQUITY' && (x.regularMarketPrice || 0) >= 5 && (x.marketCap || 0) >= 2e9 && /^[A-Z.]{1,5}$/.test(x.symbol)).forEach(x => add.push(x.symbol));
    } catch (e) { }
  }
  return add;
}
const out = path.join(process.argv[2] || 'out', 'data');
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const hotList = await hot(); const base = new Set(syms); syms = [...new Set([...syms, ...hotList])];
  console.log(`${hotList.length} titres actifs du jour, ${syms.length - base.size} nouveaux`);
  let ok = 0; const summary = {};
  for (const s of syms) {
    for (const host of ['query1', 'query2']) {
      try {
        const r = await fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${s}?interval=1m&range=1d`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (!r.ok) continue;
        const res = (await r.json()).chart.result[0], q = res.indicators.quote[0];
        const bars = (res.timestamp || []).map((t, i) => [t * 1000, q.open[i], q.high[i], q.low[i], q.close[i], q.volume[i] || 0]).filter(b => b[1] != null && b[4] != null);
        fs.writeFileSync(path.join(out, s + '.json'), JSON.stringify({ updated: Date.now(), bars }));
        const m = res.meta || {}, pc = m.chartPreviousClose ?? m.previousClose, last = bars.length ? bars[bars.length - 1] : null;
        if (last && pc) summary[s] = { c: last[4], pc, o: bars[0][1], h: Math.max(...bars.map(b => b[2])), l: Math.min(...bars.map(b => b[3])), dp: (last[4] - pc) / pc * 100, t: last[0] };
        ok++; break;
      } catch (e) { }
    }
    await sleep(150);
  }
  // VIX (indice de peur) à chaque passage
  let vix = null;
  try { const r = await fetch('https://query1.finance.yahoo.com/v8/finance/chart/%5EVIX?interval=5m&range=1d', { headers: { 'User-Agent': 'Mozilla/5.0' } }); const m = (await r.json()).chart.result[0].meta; vix = { c: m.regularMarketPrice, pc: m.chartPreviousClose ?? m.previousClose }; } catch (e) { }
  fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify({ updated: Date.now(), q: summary, vix }));
  // Volatilité quotidienne (ATR 14 jours) : calculée une fois par jour, réutilisée ensuite
  const day = new Date().toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
  let atr = null;
  try { const r = await fetch(`https://raw.githubusercontent.com/${process.env.GITHUB_REPOSITORY || 'idrissalam-ui/radar-trading'}/data/data/atr.json?t=${Date.now()}`); if (r.ok) { const j = await r.json(); if (j.day === day && Object.keys(j.a || {}).length > 20) atr = j; } } catch (e) { }
  if (!atr) {
    atr = { day, a: {} };
    for (const s of [...syms, '^VIX']) {
      try {
        const r = await fetch(`https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(s)}?interval=1d&range=2mo`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
        if (!r.ok) continue;
        const res = (await r.json()).chart.result[0], q = res.indicators.quote[0];
        let d = res.timestamp.map((t, i) => ({ d: new Date(t * 1000).toLocaleDateString('en-CA', { timeZone: 'America/New_York' }), h: q.high[i], l: q.low[i], c: q.close[i] })).filter(x => x.c != null && x.h != null);
        d = d.filter(x => x.d < day);
        if (d.length < 16) continue;
        let tr = 0; for (let k = d.length - 14; k < d.length; k++) { const x = d[k], p = d[k - 1]; tr += Math.max(x.h - x.l, Math.abs(x.h - p.c), Math.abs(x.l - p.c)); }
        const L = d[d.length - 1];
        if (s === '^VIX') atr.vixPc = L.c; else atr.a[s] = { atr: +(tr / 14).toFixed(4), pc: L.c };
      } catch (e) { }
      await sleep(100);
    }
    if (atr.a.SPY) atr.spyAtrPct = atr.a.SPY.atr / atr.a.SPY.pc * 100;
  }
  fs.writeFileSync(path.join(out, 'atr.json'), JSON.stringify(atr));
  fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify({ updated: Date.now(), symbols: syms, hot: hotList }));
  console.log(`${ok}/${syms.length} titres récupérés`);
})();
