// מעתיק את טבלאות הזכויות (טבלה 5) מ"מה נבנה סביבי": node tools/sync-rights.mjs <HITCHADSHUT>
// הכרטיס שנפתח בלחיצה על מבנה קורא מכאן. לא עורכים כאן: המקור הוא supabase/seed/<תוכנית>.table5.json שם.
import fs from 'fs'; import path from 'path';
const src = process.argv[2]; if(!src){ console.error('חסר נתיב ל-HITCHADSHUT'); process.exit(1); }
const root = new URL('..', import.meta.url).pathname, from = path.join(src, 'supabase/seed'), to = path.join(root, 'data/table5'); fs.mkdirSync(to, { recursive:true });
let n = 0; const index = {};
for(const f of fs.readdirSync(from).filter(f => f.endsWith('.table5.json'))){ const d = JSON.parse(fs.readFileSync(path.join(from, f), 'utf8')); if(!Array.isArray(d.lots)) continue;
  const slug = f.replace('.table5.json', ''); fs.writeFileSync(path.join(to, slug + '.json'), JSON.stringify({ plan:d.plan_number, source:d.source || 'הוראות התכנית, טבלה 5', notes:d.notes || [], lots:d.lots })); index[slug] = d.lots.length; n++; }
fs.writeFileSync(path.join(to, 'index.json'), JSON.stringify(index));
console.log(n, 'טבלאות זכויות');
