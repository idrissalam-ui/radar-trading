// Test historique de la stratégie de Radar Day Trading.
// Réutilise exactement le moteur de signaux de index.html sur les barres de 5 minutes des 60 derniers jours (Yahoo Finance).
const fs = require('fs');
const path = require('path');

const SYMBOLS = (process.env.SYMBOLS || 'MU,NVDA,AMD,SOXS,SQQQ').split(',');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const grab = re => { const m = html.match(re); if (!m) throw new Error('Introuvable : ' + re); return m[0]; };
let CFG = { sens: 'normal', rr: '1.5' };
const ls = { get: k => CFG[k] ?? null, set() {} };
const engine = [
  grab(/function ema\(.*?\n/),
  grab(/function atrS.*?\n/),
  grab(/function macdS.*?\n/),
  grab(/const SENS=.*?\n/),
  grab(/const P=\(\)=>.*?\n/),
  grab(/function rsiSeries[\s\S]*?return \{vw,sd,sigs,now,reg[^\n]*\n\}\n/),
].join('\n');
const zones = new Function('ls', engine + '\nreturn zones;')(ls);

const nyDate = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const nyHour = t => +new Date(t).toLocaleString('en-US', { timeZone: 'America/New_York', hour: 'numeric', hour12: false }) % 24;

async function load(sym) {
  for (const host of ['query1', 'query2']) {
    try {
      const r = await fetch(`https://${host}.finance.yahoo.com/v8/finance/chart/${sym}?interval=5m&range=60d`, { headers: { 'User-Agent': 'Mozilla/5.0' } });
      if (!r.ok) continue;
      const j = await r.json(), res = j.chart.result[0], q = res.indicators.quote[0];
      const bars = res.timestamp.map((ts, i) => ({ t: ts * 1000, o: q.open[i], h: q.high[i], l: q.low[i], c: q.close[i], v: q.volume[i] || 0 }))
        .filter(b => b.o != null && b.c != null && b.h != null && b.l != null);
      return bars;
    } catch (e) { console.error(sym, host, e.message); }
  }
  return null;
}

function run(bars) {
  const days = {};
  bars.forEach(b => (days[nyDate(b.t)] = days[nyDate(b.t)] || []).push(b));
  const sigs = [];
  for (const [d, b] of Object.entries(days)) {
    if (b.length < 30) continue;
    zones(b).sigs.forEach(s => sigs.push({ ...s, d, h: nyHour(s.at) }));
  }
  return { sigs, nDays: Object.keys(days).length, first: bars[0].c, last: bars[bars.length - 1].c };
}

function stats(sigs) {
  const n = sigs.length, w = sigs.filter(s => s.pct > 0), l = sigs.filter(s => s.pct <= 0);
  const avg = a => a.length ? a.reduce((x, s) => x + s.pct, 0) / a.length : 0;
  return { n, win: n ? w.length / n * 100 : 0, avgW: avg(w), avgL: avg(l), total: sigs.reduce((x, s) => x + s.pct, 0) };
}
const pc = v => (v >= 0 ? '+' : '') + v.toFixed(2) + ' %';
const row = (label, s) => `| ${label} | ${s.n} | ${s.n ? s.win.toFixed(0) + ' %' : '—'} | ${s.n ? pc(s.avgW) : '—'} | ${s.n ? pc(s.avgL) : '—'} | ${s.n ? pc(s.total) : '—'} |`;
const HEAD = '| | Signaux | Réussite | Gain moyen | Perte moyenne | Total (somme des trades) |\n|---|---|---|---|---|---|';

(async () => {
  let md = `# Test historique — Radar Day Trading\n\nGénéré le ${new Date().toLocaleString('fr-CA', { timeZone: 'America/Toronto' })} (heure de Montréal).\n\nDonnées : barres de 5 minutes des 60 derniers jours de bourse (Yahoo Finance), séance régulière seulement. Entrée au prix de clôture de la barre du signal, sortie au stop, à l'objectif ou à la clôture du jour. Frais de courtage et de conversion non déduits.\n\n`;
  const out = {};
  for (const sym of SYMBOLS) {
    const bars = await load(sym);
    if (!bars || bars.length < 100) { md += `## ${sym}\n\nDonnées indisponibles.\n\n`; continue; }
    md += `## ${sym}\n\n`;
    const bh = ((bars[bars.length - 1].c - bars[0].c) / bars[0].c) * 100;
    md += `Période : ${nyDate(bars[0].t)} au ${nyDate(bars[bars.length - 1].t)}. Simplement garder le titre : ${pc(bh)}.\n\n### Selon les réglages\n\n${HEAD}\n`;
    out[sym] = {}; const buyRows = [];
    for (const sens of ['prudent', 'normal', 'agressif']) for (const rr of ['1', '1.5', '2']) {
      CFG = { sens, rr };
      const r = run(bars), s = stats(r.sigs);
      out[sym][`${sens}/${rr}`] = { ...s, days: r.nDays };
      md += row(`${sens}, objectif ${rr.replace('.', ',')}×`, s) + '\n';
      buyRows.push(row(`${sens}, objectif ${rr.replace('.', ',')}×`, stats(r.sigs.filter(x => x.t === 'buy'))));
    }
    md += `\n### Achats seulement (sans vente à découvert, comme dans un REER)\n\n${HEAD}\n${buyRows.join('\n')}\n`;
    CFG = { sens: 'normal', rr: '1.5' };
    const r = run(bars);
    md += `\n### Réglage par défaut (normal, 1,5×) : par type de signal\n\n${HEAD}\n`;
    const names = [...new Set(r.sigs.map(s => s.name))];
    names.forEach(nm => md += row(nm, stats(r.sigs.filter(s => s.name === nm))) + '\n');
    md += `\n### Réglage par défaut : par heure d'entrée\n\n${HEAD}\n`;
    [...new Set(r.sigs.map(s => s.h))].sort((a, b) => a - b).forEach(h => md += row(`${h} h`, stats(r.sigs.filter(s => s.h === h))) + '\n');
    md += '\n';
  }
  fs.writeFileSync(path.join(__dirname, 'results.md'), md);
  fs.writeFileSync(path.join(__dirname, 'results.json'), JSON.stringify(out, null, 1));
  console.log(md);
})();
