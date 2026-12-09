// Récupère les barres d'une minute de la séance du jour (Yahoo Finance) pour que l'appli les ait dès son ouverture.
const fs = require('fs'), path = require('path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const lists = [...html.matchAll(/\['([A-Z.]+)'(?:,'[A-Z.]+')*\]/g)].map(m => m[0].match(/[A-Z.]+/g)).flat();
const extra = fs.existsSync(path.join(__dirname, 'symbols.txt')) ? fs.readFileSync(path.join(__dirname, 'symbols.txt'), 'utf8').split(/\s+/).filter(Boolean) : [];
const etfs = [...html.matchAll(/\b([A-Z]{2,4}):\['/g)].map(m => m[1]);
const syms = [...new Set([...lists, ...etfs, ...extra, 'SPY', 'QQQ'])].filter(s => /^[A-Z.]{1,6}$/.test(s));
const out = path.join(process.argv[2] || 'out', 'data');
fs.mkdirSync(out, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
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
  fs.writeFileSync(path.join(out, 'summary.json'), JSON.stringify({ updated: Date.now(), q: summary }));
  fs.writeFileSync(path.join(out, 'index.json'), JSON.stringify({ updated: Date.now(), symbols: syms }));
  console.log(`${ok}/${syms.length} titres récupérés`);
})();
