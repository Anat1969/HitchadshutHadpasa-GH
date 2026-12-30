#!/usr/bin/env node
// סנכרון הנתונים והתקן מ-PLANS-GH. שימוש: node tools/sync-data.mjs ../PLANS-GH   (עם --check: רק בדיקה שאין הבדל)
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), src = process.argv[2], check = process.argv.includes('--check');
if(!src){ console.error('חסר הנתיב ל-PLANS-GH'); process.exit(1); }
const MAP = [['data/renewal-twin.json', 'data/renewal-twin.json'], ['data/taba-volumes.json', 'data/taba-volumes.json'], ['standard/urban-standard.mjs', 'standard/urban-standard.mjs'],
  ...fs.readdirSync(path.join(src, 'data/urban-standard/taba-lots')).filter(f => f.endsWith('.geojson')).map(f => ['data/urban-standard/taba-lots/' + f, 'data/lots/' + f])];
let diff = 0;
for(const [a, b] of MAP){ const A = fs.readFileSync(path.join(src, a)), B = fs.existsSync(path.join(ROOT, b)) ? fs.readFileSync(path.join(ROOT, b)) : null;
  if(B && A.equals(B)) continue; diff++; console.log(check ? 'שונה:' : 'עודכן:', b); if(!check) fs.writeFileSync(path.join(ROOT, b), A); }
console.log(diff ? `${diff} קבצים ${check ? 'שונים' : 'עודכנו'}. אחרי עדכון: node tools/osm-context.mjs && node tests/check.mjs` : 'זהה ל-PLANS-GH');
process.exit(check && diff ? 1 : 0);
