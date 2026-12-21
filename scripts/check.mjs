// Checks the question bank before you push: node scripts/check.mjs
import { readFileSync } from 'node:fs';
const t = readFileSync(new URL('../public/questions.js', import.meta.url), 'utf8');
let cats;
try { cats = JSON.parse(t.slice(t.indexOf('['), t.lastIndexOf(']') + 1)); }
catch (e) { console.error('questions.js is not valid JSON after "window.ACC_CATS=":', e.message); process.exit(1); }
const norm = s => String(s).toLowerCase().replace(/&/g, ' and ').replace(/[’']/g, '').replace(/[^a-z0-9%]+/g, ' ').trim().replace(/^(a|an|the) /, '').replace(/ /g, '').replace(/(.{3,})s$/, '$1');
let bad = 0, answers = 0; const qs = new Set();
cats.forEach((c, i) => {
  const where = `#${i} "${c.q}"`;
  if (typeof c.l !== 'string' || /[^bim]/.test(c.l)) { bad++; console.error(where, 'l must use only b, i, m'); }
  if (!c.q || !c.h || !c.a) { bad++; console.error(where, 'needs q, h and a'); }
  if (qs.has(c.q)) { bad++; console.error(where, 'duplicate question'); } qs.add(c.q);
  const seen = {};
  (c.a || '').split('|').forEach(x => {
    answers++;
    if (!/^[^=]+=[1-5]$/.test(x)) { bad++; console.error(where, 'bad answer:', x); return; }
    x.split('=')[0].split(';').forEach(n => { const k = norm(n); if (seen[k] && seen[k] !== x) { bad++; console.error(where, `"${n}" clashes with "${seen[k]}"`); } seen[k] = x; });
  });
});
const per = l => cats.filter(c => c.l.includes(l)).length;
console.log(`${cats.length} prompts, ${answers} answers. Beginner ${per('b')}, Intermediate ${per('i')}, Master ${per('m')}.`);
if (bad) { console.error(`${bad} problem(s).`); process.exit(1); }
console.log('All good.');
