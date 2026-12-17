// Notifications sur le téléphone (application gratuite ntfy) pour le mode agressif.
// Même règle que l'onglet Agressif de index.html.
const fs = require('fs'), path = require('path');
const dir = path.join(process.argv[2] || 'out', 'data');
const TOPIC = fs.readFileSync(path.join(__dirname, 'ntfy-topic.txt'), 'utf8').trim();
const APP = 'https://idrissalam-ui.github.io/radar-trading/';
const AGG = ['MU','NVDA','AMD','AVGO','AAPL','MSFT','TSLA','META','AMZN','GOOGL','SMCI','PLTR','INTC','ARM','JPM','XOM','LLY','NFLX','SOXS','SOXL','SQQQ','TQQQ','SPXS','SPXL','SPY','QQQ','SMH','XLF','XLE','IWM'];
const INV = new Set(['SQQQ', 'SOXS', 'SPXS']);
const PICK = 635;
const NY = t => { const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', weekday: 'short', hour: 'numeric', minute: 'numeric', hour12: false }).formatToParts(new Date(t)).map(x => [x.type, x.value])); return { wd: p.weekday, m: (+p.hour % 24) * 60 + +p.minute }; };
const nyDay = t => new Date(t).toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const f2 = x => x.toFixed(2).replace('.', ',');
const rd = f => { try { return JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); } catch (e) { return null; } };
async function send(title, message, priority = 4) {
  try { await fetch('https://ntfy.sh/', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ topic: TOPIC, title, message, priority, click: APP, tags: ['chart_with_upwards_trend'] }) }); console.log('Notification :', title); } catch (e) { console.log('ntfy', e.message); }
}
(async () => {
  const now = Date.now(), today = nyDay(now), { wd, m } = NY(now);
  if (wd === 'Sat' || wd === 'Sun' || m < PICK || m > 960) return;
  const atr = rd('atr.json'); if (!atr || atr.day !== today) return;
  let st = rd('notify.json');
  if (!st) { try { const r = await fetch(`https://raw.githubusercontent.com/${process.env.GITHUB_REPOSITORY || 'idrissalam-ui/radar-trading'}/data/data/notify.json?t=${now}`); if (r.ok) st = await r.json(); } catch (e) { } }
  if (!st || st.day !== today) st = { day: today, sent: {} };
  const bars = {};
  for (const s of AGG) { const j = rd(s + '.json'); if (j && j.bars) bars[s] = j.bars.filter(x => nyDay(x[0]) === today && NY(x[0]).m >= 570 && NY(x[0]).m < 960); }
  const fav = atr.vixPc >= 20 || atr.spyAtrPct >= 1.2;
  const meas = (s, mm) => { const b0 = bars[s], a = atr.a[s]; if (!b0 || !a) return null; const b = b0.filter(x => NY(x[0]).m < mm); if (b.length < 5) return null; let pv = 0, vv = 0, ab = 0, w = 0; b.forEach(x => { pv += (x[2] + x[3] + x[4]) / 3 * x[5]; vv += x[5]; w = vv ? pv / vv : x[4]; if (x[4] > w) ab++; }); const c = b[b.length - 1][4], o = b[0][1]; return { sym: s, c, w, sc: Math.min((c - o) / a.atr + .3, (c - a.pc) / a.atr), above: ab / b.length, atr: a.atr }; };
  const lastM = Math.max(0, ...Object.values(bars).map(b => b.length ? NY(b[b.length - 1][0]).m : 0));
  if (lastM < PICK - 1) return;
  if (!st.pick) {
    const spy = meas('SPY', PICK), spUp = spy ? spy.c > spy.w : null;
    const ok = AGG.map(s => meas(s, PICK)).filter(Boolean).sort((x, y) => y.sc - x.sc).filter(x => { if (x.c <= x.w) return false; const stop = Math.min(x.w - .1 * x.atr, x.c - .25 * x.atr), R = (x.c - stop) / x.c; if (R <= 0 || R > (fav ? .2 : .05)) return false; if (fav) return true; if (x.sc < .3 || x.above < .5) return false; if (x.sym === 'SPY' || spUp == null) return true; return INV.has(x.sym) ? !spUp : spUp; });
    const b = ok[0];
    st.pick = b ? { sym: b.sym, e: +b.c.toFixed(2), stop: +Math.min(b.w - .1 * b.atr, b.c - .25 * b.atr).toFixed(2), fav } : { none: true };
  }
  const p = st.pick;
  if (!st.sent.pick) {
    st.sent.pick = 1;
    if (p.none) { if (m <= PICK + 15) await send('Mode agressif : pas d\'achat aujourd\'hui', fav ? 'Aucun titre au-dessus de son prix moyen (VWAP).' : 'Période calme et aucun titre assez net.', 2); }
    else if (m > PICK + 15) st.late = 1;
    else if (m <= PICK + 15) { const lim = p.e + .5 * (p.e - p.stop), lb = bars[p.sym] || [], lp = lb.length ? lb[lb.length - 1][4] : p.e; if (lp > lim || lp <= p.stop) { st.late = 1; await send(`Choix du jour : ${p.sym}, déjà trop tard`, `À 10 h 35 le choix était ${p.sym} à ${f2(p.e)} $, mais le prix est déjà à ${f2(lp)} $. N'achète pas aujourd'hui.`, 3); } else await send(`Acheter ${p.sym}${p.fav ? '' : ' (demi-mise)'}`, `Prix ${f2(p.e)} $, stop ${f2(p.stop)} $ à placer tout de suite. Valable jusqu'à 10 h 50 et seulement si le prix reste sous ${f2(lim)} $. Vente de tout à 15 h 50.`, 5); }
  }
  if (!p.none && !st.late && st.sent.pick) {
    const b = bars[p.sym] || [], last = b.length ? b[b.length - 1][4] : null;
    if (!st.sent.stop && b.some(x => NY(x[0]).m >= PICK && x[3] <= p.stop)) { st.sent.stop = 1; await send(`${p.sym} : stop touché`, `Le prix est passé sous ${f2(p.stop)} $. Si tu l'as acheté, vends tout.`, 5); }
    if (!st.sent.close && !st.sent.stop && m >= 945) { st.sent.close = 1; await send(`Vendre ${p.sym} avant 15 h 50`, `Si tu l'as acheté ce matin : vends tout maintenant${last ? ` (dernier prix ${f2(last)} $)` : ''}. Rien n'est gardé la nuit.`, 5); }
  }
  fs.writeFileSync(path.join(dir, 'notify.json'), JSON.stringify(st));
})();
