// מעתיק מ-PLANS-GH את המודלים של תוכניות הבינוי שמודפסות כאן, ובונה את האינדקס: לכל תב"ע, תוכניות הבינוי שבתוכה.
// שימוש: node tools/sync-sites.mjs <PLANS-GH>
import fs from 'fs'; import path from 'path';
const src = process.argv[2]; if(!src){ console.error('חסר נתיב ל-PLANS-GH'); process.exit(1); }
const root = new URL('..', import.meta.url).pathname, J = f => JSON.parse(fs.readFileSync(f, 'utf8'));
// תיקים שיש להם מודל מהשרטוט של האדריכל, ושנבדקו כאן בהדפסה. מוסיפים תיק אחרי בדיקה.
const ENABLED = { '1887':'נאות ספיר' };
const norm = t => String(t || '').replace('//', '/').replace(/^תמל /, 'תמל/').replace('603-03117784', '603-0317784');
const twin = J(path.join(src, 'data/building-twin.json')).plans, ix = J(path.join(src, 'layers/index.json'));
const level = p => { const d = path.join(src, 'layers', String(p.tik)), e = ix[p.tik] || {};
  if(!fs.existsSync(path.join(d, 'floors.json'))) return 'none';
  const f = J(path.join(d, 'floors.json')); if(e.taba || f.estimate) return 'taba';
  if(fs.existsSync(path.join(d, 'concept.json'))) return 'concept';
  return Object.values(f.plans || {}).some(q => (q.open || []).length) ? 'drawing' : 'bim'; };
const sites = [], byTaba = {};
for(const p of twin){ const tik = String(p.tik || ''), taba = norm(p.taba), lv = level(p), on = !!ENABLED[tik] && lv !== 'taba' && lv !== 'none';
  (byTaba[taba] = byTaba[taba] || []).push({ number:p.plan_number, tik, place:p.place || '', status:p.status || '', level:lv, slug:on ? 'tb-' + tik : null });
  if(!on) continue;
  const dir = path.join(root, 'data/sites', tik); fs.mkdirSync(dir, { recursive:true });
  for(const f of ['model.json', 'floors.json']) fs.copyFileSync(path.join(src, 'layers', tik, f), path.join(dir, f));
  const fl = J(path.join(dir, 'floors.json'));
  sites.push({ tik, slug:'tb-' + tik, number:p.plan_number, taba, title:ENABLED[tik], place:p.place || '', status:p.status || '', source:fl.source || '', buildings:new Set((fl.buildings || []).map(b => String(b.id).replace(/\d+$/, ''))).size });
}
fs.writeFileSync(path.join(root, 'data/sites/index.json'), JSON.stringify({ source:'PLANS-GH: data/building-twin.json, layers/<תיק>/', built:new Date().toISOString().slice(0, 10), sites, byTaba }, null, 1) + '\n');
console.log(`${sites.length} תוכניות בינוי להדפסה, ${twin.length} באינדקס, ${Object.keys(byTaba).length} תב"עות`);
