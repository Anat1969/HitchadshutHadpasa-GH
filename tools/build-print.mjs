#!/usr/bin/env node
// בניית קובצי הדפסה משורת הפקודה.
//   node tools/build-print.mjs <slug|all> [--printer 256] [--scale auto|2000] [--state planned|existing] [--whole] [--out examples]
// ברירת המחדל: מודל פריק לפי ייעודים (לוח וחלקים נשלפים). --whole: גוף אחד.
// כותב <out>/<slug>-<קנה מידה>.stl, .3mf ו-.json (מידות, אומדן ומה הודפס).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Module from '../vendor/manifold.js';
import { createEngine } from '../lib/print-engine.mjs';
import { loadPlans, decodeContext } from '../lib/plans.mjs';
import { toSTL, to3MF, to3MFGroups } from '../lib/export.mjs';
import { PRINTERS, DEFAULT_PRINTER } from '../lib/print-standard.mjs';
import { partList, tabaGroups } from '../lib/parts.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => { const f = path.join(ROOT, p); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; };
const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i >= 0 ? a[i + 1] : d; };
const target = a[0] || 'all', out = path.join(ROOT, opt('out', 'examples'));
const printer = PRINTERS.find(p => p.id === opt('printer', DEFAULT_PRINTER));
let engine = await createEngine(Module);
const plans = loadPlans(read).filter(p => target === 'all' || p.slug === target);
if(!plans.length){ console.error('לא נמצאה תוכנית:', target); process.exit(1); }
fs.mkdirSync(out, { recursive:true });
let bad = 0;
for(const plan of plans){
  const t0 = Date.now(); engine = await createEngine(Module);
  const m = engine.build(plan, decodeContext(read(`data/context/${plan.slug}.json`)), plan.lotsFile ? read(plan.lotsFile) : null,
    { printer, scale:opt('scale', 'auto'), state:opt('state', 'planned'), split:!a.includes('--whole') });
  const base = `${plan.slug}-1-${m.scale}` + (opt('state', 'planned') === 'existing' ? '-existing' : '');
  if(!a.includes('--dry')){
    if(m.split) fs.writeFileSync(path.join(out, base + '-parik.3mf'), to3MFGroups(tabaGroups(m, engine), `${plan.title} ${plan.number} 1:${m.scale}`));
    else { fs.writeFileSync(path.join(out, base + '.stl'), toSTL(engine.mesh(m.solid), plan.number));
      fs.writeFileSync(path.join(out, base + '.3mf'), to3MF(partList(m, engine), `${plan.title} 1:${m.scale}`)); }
    fs.writeFileSync(path.join(out, base + (m.split ? '-parik' : '') + '.json'), JSON.stringify({ plan:plan.number, title:plan.title, scale:m.scale, printer:printer.id, angle:m.angle,
      size_mm:m.size.map(v => +v.toFixed(1)), fits:m.fits, tiles:m.tiles, printed:m.used, notes:m.notes, stats:m.stats }, null, 1));
  }
  if(!m.stats.watertight || m.stats.bodies !== 1) bad++;
  console.log(plan.slug.padEnd(16), ('1:' + m.scale).padEnd(8), m.size.map(v => v.toFixed(0)).join('×').padEnd(12), m.fits ? 'נכנס' : `אריחים ${m.tiles.nx}×${m.tiles.ny}`,
    '| משולשים', m.stats.tris, '| אטום', m.stats.watertight, 'גופים', m.stats.bodies, m.split ? `| פריק: ${m.stats.pieces} חלקים` : '', '|', m.stats.grams.toFixed(0), 'גרם', m.stats.hours.toFixed(1), 'שעות |', m.used.join(','), '|', Date.now() - t0, 'ms');
}
process.exit(bad ? 1 : 0);
