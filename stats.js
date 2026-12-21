/* Play counter and player feedback for Accountillion.
   Stored in one Durable Object (SQLite), so counts are exact and nothing is double-written.
   Privacy: no names, emails, cookies or IP addresses are stored. IPs are only held in memory
   for an hour to stop one visitor from flooding the counter or the feedback box.
   Owner page: /stats?key=<STATS_KEY>  (set STATS_KEY as a secret in the Cloudflare dashboard). */
import { DurableObject } from 'cloudflare:workers';

const LV = ['b', 'i', 'm'], MODES = ['play', 'daily'], KINDS = ['suggest', 'ranking', 'bug', 'other'];
const LVN = { b: 'Beginner', i: 'Intermediate', m: 'Master' };
const TN = ['Intern', 'Associate', 'Senior Associate', 'Manager', 'Partner'];
const LIMIT = { event: 150, feedback: 8 }; // per visitor per hour
const day = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date());
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, n);

export class Stats extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS counts(day TEXT, k TEXT, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(day, k));
      CREATE TABLE IF NOT EXISTS feedback(id INTEGER PRIMARY KEY AUTOINCREMENT, ts INTEGER, lv TEXT, prompt TEXT, answer TEXT, kind TEXT, text TEXT)`);
    this.seen = new Map(); this.hour = '';
  }
  allow(ip, what) {
    const h = new Date().toISOString().slice(0, 13);
    if (h !== this.hour) { this.seen.clear(); this.hour = h; }
    const k = what + ':' + ip, n = (this.seen.get(k) || 0) + 1;
    this.seen.set(k, n);
    return n <= LIMIT[what];
  }
  event(ip, keys) {
    if (!this.allow(ip, 'event')) return false;
    const d = day();
    for (const k of keys) this.sql.exec('INSERT INTO counts(day,k,n) VALUES(?,?,1) ON CONFLICT(day,k) DO UPDATE SET n=n+1', d, k);
    return true;
  }
  feedback(ip, f) {
    if (!this.allow(ip, 'feedback')) return false;
    this.sql.exec('INSERT INTO feedback(ts,lv,prompt,answer,kind,text) VALUES(?,?,?,?,?,?)', Date.now(), f.lv, f.prompt, f.answer, f.kind, f.text);
    this.sql.exec('DELETE FROM feedback WHERE id <= (SELECT MAX(id) FROM feedback) - 5000');
    return true;
  }
  report() {
    return {
      total: this.sql.exec('SELECT k, SUM(n) AS n FROM counts GROUP BY k').toArray(),
      days: this.sql.exec('SELECT day, k, n FROM counts WHERE day >= ? ORDER BY day DESC', new Date(Date.now() - 15 * 864e5).toISOString().slice(0, 10)).toArray(),
      feedback: this.sql.exec('SELECT * FROM feedback ORDER BY id DESC LIMIT 300').toArray()
    };
  }
}

const stub = env => env.STATS.get(env.STATS.idFromName('global'));
const ipOf = r => r.headers.get('cf-connecting-ip') || 'unknown';
async function body(request) {
  if (request.method !== 'POST') return null;
  const t = await request.text();
  if (t.length > 2000) return null;
  try { const o = JSON.parse(t); return o && typeof o === 'object' ? o : null; } catch { return null; }
}

export async function handleEvent(request, env) {
  if (!env.STATS) return new Response(null, { status: 204 });
  const b = await body(request);
  if (!b) return json({ error: 'bad_request' }, 400);
  const lv = LV.includes(b.lv) ? b.lv : null, mode = MODES.includes(b.mode) ? b.mode : null;
  let keys;
  if (b.t === 'start' && lv && mode) keys = ['start', `start:${lv}:${mode}`];
  else if (b.t === 'finish' && lv && mode) keys = ['finish', `finish:${lv}:${mode}`];
  else if (b.t === 'answer' && lv) {
    const tier = Number.isInteger(b.tier) && b.tier >= -1 && b.tier <= 4 ? b.tier : null;
    if (tier === null) return json({ error: 'bad_request' }, 400);
    keys = ['answer', `tier:${tier}`, `answer:${lv}`];
    if (b.ai) keys.push('ai');
  } else return json({ error: 'bad_request' }, 400);
  const ok = await stub(env).event(ipOf(request), keys);
  return ok ? new Response(null, { status: 204 }) : json({ error: 'rate_limited' }, 429);
}

export async function handleFeedback(request, env) {
  if (!env.STATS) return json({ error: 'not_configured' }, 503);
  const b = await body(request);
  const text = clip(b?.text, 500);
  if (!b || !text || !KINDS.includes(b.kind)) return json({ error: 'bad_request' }, 400);
  const f = { lv: LV.includes(b.lv) ? b.lv : '', prompt: clip(b.prompt, 160), answer: clip(b.answer, 60), kind: b.kind, text };
  const ok = await stub(env).feedback(ipOf(request), f);
  return ok ? json({ ok: true }) : json({ error: 'rate_limited' }, 429);
}

export async function handleStatsPage(request, env) {
  const url = new URL(request.url), key = url.searchParams.get('key') || '';
  const page = (inner, s = 200) => new Response(`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Accountillion stats</title>
<style>body{font:16px/1.45 system-ui,sans-serif;margin:0;padding:24px;max-width:1000px;margin:auto;color:#14142a;background:#f6f1e3}h1{font-size:24px}h2{font-size:18px;margin-top:28px}
.tiles{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px}.tile{background:#fff;border:2px solid #14142a;padding:12px}.tile b{display:block;font-size:28px}.tile span{color:#555;font-size:14px}
table{border-collapse:collapse;width:100%;background:#fff}th,td{border:1px solid #c9c2ad;padding:6px 8px;text-align:left;vertical-align:top;font-size:14px}th{background:#e6dfc8}td.n{text-align:right;font-variant-numeric:tabular-nums}.wrap{overflow-x:auto}.k{white-space:nowrap}small{color:#555}</style></head><body>${inner}</body></html>`,
    { status: s, headers: { 'content-type': 'text/html;charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex' } });
  if (!env.STATS_KEY) return page('<h1>Stats are not set up yet</h1><p>Add a secret named <code>STATS_KEY</code> to the Worker in the Cloudflare dashboard, then open <code>/stats?key=</code> followed by that value.</p>', 503);
  if (!(await same(key, env.STATS_KEY))) return page('<h1>Not found</h1>', 404);
  if (!env.STATS) return page('<h1>Stats storage is not connected</h1>', 503);
  const r = await stub(env).report();
  const T = Object.fromEntries(r.total.map(x => [x.k, x.n])), g = k => T[k] || 0;
  const pct = (a, b) => b ? Math.round(100 * a / b) + '%' : '–';
  const tile = (n, l) => `<div class="tile"><b>${typeof n === 'number' ? n.toLocaleString('en-US') : n}</b><span>${l}</span></div>`;
  const byDay = {};
  for (const x of r.days) (byDay[x.day] ||= {})[x.k] = x.n;
  const lvRows = LV.map(l => `<tr><td>${LVN[l]}</td>${MODES.map(m => `<td class="n">${g(`start:${l}:${m}`)}</td><td class="n">${g(`finish:${l}:${m}`)}</td>`).join('')}<td class="n">${g(`answer:${l}`)}</td></tr>`).join('');
  const tierRows = [...TN.map((n, i) => [n, g(`tier:${i}`)]), ['No offer (pass or time out)', g('tier:-1')]].map(([n, c]) => `<tr><td>${n}</td><td class="n">${c}</td><td class="n">${pct(c, g('answer'))}</td></tr>`).join('');
  const dayRows = Object.keys(byDay).sort().reverse().map(d => { const o = byDay[d]; return `<tr><td class="k">${d}</td><td class="n">${o.start || 0}</td><td class="n">${o.finish || 0}</td><td class="n">${(o['start:b:daily'] || 0) + (o['start:i:daily'] || 0) + (o['start:m:daily'] || 0)}</td><td class="n">${o.answer || 0}</td><td class="n">${o.ai || 0}</td></tr>`; }).join('') || '<tr><td colspan="6">No plays yet.</td></tr>';
  const KN = { suggest: 'Suggested answer', ranking: 'Ranking looks wrong', bug: 'Bug', other: 'Other' };
  const fbRows = r.feedback.map(f => `<tr><td class="k">${new Date(f.ts).toLocaleString('en-US', { timeZone: 'America/Los_Angeles', dateStyle: 'short', timeStyle: 'short' })}</td><td>${esc(KN[f.kind] || f.kind)}</td><td>${esc(LVN[f.lv] || '')}</td><td>${esc(f.prompt)}${f.answer ? `<br><small>Their answer: ${esc(f.answer)}</small>` : ''}</td><td>${esc(f.text)}</td></tr>`).join('') || '<tr><td colspan="5">No feedback yet.</td></tr>';
  return page(`<h1>Accountillion stats</h1><p><small>All counts since the counter went live. Days are Pacific time. No personal data is stored.</small></p>
<div class="tiles">${tile(g('start'), 'rounds started')}${tile(g('finish'), 'rounds finished')}${tile(pct(g('finish'), g('start')), 'finish rate')}${tile(g('start:b:daily') + g('start:i:daily') + g('start:m:daily'), 'daily climbs started')}${tile(g('answer'), 'prompts answered or passed')}${tile(g('ai'), 'answers ruled on by the AI')}</div>
<h2>Last 15 days</h2><div class="wrap"><table><tr><th>Day</th><th>Rounds started</th><th>Finished</th><th>Daily climbs</th><th>Prompts</th><th>AI rulings</th></tr>${dayRows}</table></div>
<h2>By level</h2><div class="wrap"><table><tr><th>Level</th><th>Unlimited started</th><th>Unlimited finished</th><th>Daily started</th><th>Daily finished</th><th>Prompts</th></tr>${lvRows}</table></div>
<h2>Results</h2><div class="wrap"><table><tr><th>Result</th><th>Count</th><th>Share</th></tr>${tierRows}</table></div>
<h2>Feedback (${r.feedback.length}${r.feedback.length === 300 ? '+, newest 300' : ''})</h2><div class="wrap"><table><tr><th>When</th><th>Type</th><th>Level</th><th>Prompt</th><th>Message</th></tr>${fbRows}</table></div>`);
}

async function same(a, b) {
  const h = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let d = 0; for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
