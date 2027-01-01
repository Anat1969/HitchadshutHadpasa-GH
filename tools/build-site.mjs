#!/usr/bin/env node
// בונה קובצי הדפסה לתוכנית בינוי:  node tools/build-site.mjs <tb-1887|all> [--printer 256] [--scale auto] [--out examples] [--dry]
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import Module from '../vendor/manifold.js';
import { createEngine } from '../lib/print-engine.mjs';
import { buildSite } from '../lib/site-engine.mjs';
import { toSTL, to3MFGroups, zip } from '../lib/export.mjs';
import { PRINTERS, DEFAULT_PRINTER } from '../lib/print-standard.mjs';
import { siteGroups } from '../lib/parts.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), read = p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const a = process.argv.slice(2), opt = (n, d) => { const i = a.indexOf('--' + n); return i >= 0 ? a[i + 1] : d; };
const target = a[0] || 'all', out = path.join(ROOT, opt('out', 'examples')), printer = PRINTERS.find(p => p.id === opt('printer', DEFAULT_PRINTER));
const sites = read('data/sites/index.json').sites.filter(s => target === 'all' || s.slug === target);
if(!sites.length){ console.error('לא נמצאה תוכנית בינוי:', target); process.exit(1); }
let bad = 0;
for(const s of sites){
  const engine = await createEngine(Module), m = buildSite(engine, { plan:s, model:read(`data/sites/${s.tik}/model.json`), floors:read(`data/sites/${s.tik}/floors.json`) }, { printer, scale:opt('scale', 'auto') });
  const base = `${s.slug}-1-${m.scale}`;
  if(!a.includes('--dry')){ fs.mkdirSync(out, { recursive:true });
    fs.writeFileSync(path.join(out, base + '.3mf'), to3MFGroups(siteGroups(m, engine), `${s.title} ${s.number} 1:${m.scale}`));
    fs.writeFileSync(path.join(out, base + '-stl.zip'), zip([{ name:`${base}-luach.stl`, data:toSTL(engine.mesh(m.plate), s.number) }, ...m.bodies.map((q, i) => ({ name:`${base}-binyan-${i + 1}.stl`, data:toSTL(engine.mesh(m.parts[q]), s.number) }))]));
    fs.writeFileSync(path.join(out, base + '.json'), JSON.stringify({ plan:s.number, taba:s.taba, title:s.title, scale:m.scale, printer:printer.id, angle:m.angle, size_mm:m.size.map(v => +v.toFixed(1)), fits:m.fits,
      printed:m.used, counts:m.counts, filaments:m.filaments, swaps:m.swaps, notes:m.notes, stats:m.stats }, null, 1)); }
  if(!m.stats.watertight || m.stats.bodies !== 1) bad++;
  console.log(s.slug, '1:' + m.scale, m.size.map(v => v.toFixed(0)).join('×'), m.fits ? 'נכנס' : 'לא נכנס', '| לוח', m.stats.plateGrams.toFixed(0), 'גרם, סה"כ', m.stats.grams.toFixed(0), 'גרם,', m.stats.hours.toFixed(1), 'שעות,', m.swaps, 'החלפות |', m.stats.pieces, 'חלקים | אטום', m.stats.watertight);
}
process.exit(bad ? 1 : 0);
