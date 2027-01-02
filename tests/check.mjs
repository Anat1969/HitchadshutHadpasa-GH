#!/usr/bin/env node
// בדיקת המסירה: כל תוכנית, בכל מדפסת, יוצאת גוף אטום אחד שנכנס למשטח, וה-STL נבדק שוב בלי תלות במנוע.
//   node tests/check.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Module from '../vendor/manifold.js';
import { createEngine } from '../lib/print-engine.mjs';
import { loadPlans, decodeContext } from '../lib/plans.mjs';
import { toSTL, to3MF, to3MFGroups } from '../lib/export.mjs';
import { buildSite } from '../lib/site-engine.mjs';
import { siteGroups, tabaGroups } from '../lib/parts.mjs';
import { PRINTERS, SCALES, LIMITS } from '../lib/print-standard.mjs';
import { partList } from '../lib/parts.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = p => { const f = path.join(ROOT, p); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : null; };
let engine = await createEngine(Module); const plans = loadPlans(read);
let fail = 0, n = 0; const bad = (...a) => { fail++; console.log('נכשל:', ...a); };

// בדיקה עצמאית של STL: כל צלע משותפת בדיוק לשני משולשים, ובכיוונים הפוכים
function stlClosed(u8){
  const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), nt = dv.getUint32(80, true), ids = new Map(), edges = new Map();
  if(u8.length !== 84 + nt * 50) return 'אורך הקובץ לא תואם למספר המשולשים';
  const id = o => { const k = dv.getFloat32(o, true) + ',' + dv.getFloat32(o + 4, true) + ',' + dv.getFloat32(o + 8, true); if(!ids.has(k)) ids.set(k, ids.size); return ids.get(k); };
  for(let t = 0; t < nt; t++){ const o = 84 + t * 50 + 12, v = [id(o), id(o + 12), id(o + 24)];
    for(let i = 0; i < 3; i++){ const a = v[i], b = v[(i + 1) % 3]; if(a === b) return 'משולש מנוון'; const k = a < b ? a + '_' + b : b + '_' + a; edges.set(k, (edges.get(k) || 0) + (a < b ? 1 : 1000)); } }
  for(const c of edges.values()) if(c !== 1001) return 'צלע פתוחה או כפולה';
  return null;
}
for(const pr of PRINTERS) for(const plan of plans){
  engine = await createEngine(Module);   // מופע חדש לכל תוכנית: הזיכרון של הקודם משתחרר
  const ctx = decodeContext(read(`data/context/${plan.slug}.json`)), lots = plan.lotsFile ? read(plan.lotsFile) : null;
  for(const state of pr.id === '256' ? ['planned', 'existing'] : ['planned']){
    const m = engine.build(plan, ctx, lots, { printer:pr, scale:'auto', state }), tag = `${plan.slug} ${pr.id} ${state} 1:${m.scale}`; n++;
    if(!m.stats.watertight) bad(tag, 'לא אטום');
    if(m.stats.bodies !== 1) bad(tag, 'גופים:', m.stats.bodies);
    if(!m.fits && m.scale !== SCALES[SCALES.length - 1]) bad(tag, 'לא נכנס למשטח', m.size.map(v => v.toFixed(0)).join('×'));
    if(m.size[2] > pr.z) bad(tag, 'גבוה מהמדפסת');
    if(!SCALES.includes(m.scale)) bad(tag, 'קנה מידה מחוץ לסולם');
    if(m.solid.boundingBox().min[2] < -1e-6) bad(tag, 'יורד מתחת למשטח');
    if(pr.id === '256' && state === 'planned'){
      const err = stlClosed(toSTL(engine.mesh(m.solid))); if(err) bad(tag, 'STL:', err);
      const z = to3MF(partList(m, engine), plan.title); if(z[0] !== 0x50 || z[1] !== 0x4b) bad(tag, '3MF אינו ZIP');
    }
  }
}
// אריחים: קנה מידה כפוי שגדול מהמשטח נחתך לגופים אטומים
{ const plan = plans.find(p => p.slug === '112-101-02-3'), pr = PRINTERS.find(p => p.id === '220');
  const m = engine.build(plan, decodeContext(read(`data/context/${plan.slug}.json`)), read(plan.lotsFile), { printer:pr, scale:2000, state:'planned' }), tiles = engine.tile(m, pr); n++;
  if(m.fits || tiles.length < 2) bad('אריחים: ציפיתי לכמה אריחים');
  for(const t of tiles){ const b = t.solid.boundingBox(); if(b.max[0] - b.min[0] > pr.x || b.max[1] - b.min[1] > pr.y) bad('אריח גדול מהמשטח'); const e = stlClosed(toSTL(engine.mesh(t.solid))); if(e) bad('אריח:', e); }
}
// תב"ע פריקה לפי ייעודים: לוח אטום אחד, כל חלק אטום, החלקים לא חודרים ללוח, והקובץ נפתח
let nSplit = 0, nColored = 0;
{ const pr = PRINTERS.find(p => p.id === '256');
  for(const plan of plans){ engine = await createEngine(Module);
    const m = engine.build(plan, decodeContext(read(`data/context/${plan.slug}.json`)), plan.lotsFile ? read(plan.lotsFile) : null, { printer:pr, scale:'auto', state:'planned', split:true }), tag = `${plan.slug} פריק 1:${m.scale}`; n++;
    if(Object.keys(m.parts).some(q => q.startsWith('lot:'))) nColored++;
    for(const a of Object.keys(m.parts).filter(q => q.startsWith('lot:'))) for(const b of Object.keys(m.parts).filter(q => q.startsWith('lot:') && q > a)) if(m.parts[a].intersect(m.parts[b]).volume() > 0.5) bad(tag, 'שני ייעודים על אותה קרקע', a, b);
    if(!m.split) continue; nSplit++;
    if(!m.stats.watertight) bad(tag, 'לא אטום'); if(m.stats.bodies !== 1) bad(tag, 'הלוח אינו גוף אחד:', m.stats.bodies);
    { const e = stlClosed(toSTL(engine.mesh(m.plate))); if(e) bad(tag, 'לוח STL:', e); }
    for(const q in m.pieces) for(const body of m.pieces[q]){ if(body.intersect(m.plate).volume() > 0.5) bad(tag, q, 'חודר ללוח'); const e = stlClosed(toSTL(engine.mesh(body))); if(e) bad(tag, q, 'STL:', e); }
    const ps = Object.values(m.pieces).flat(); for(let i = 0; i < ps.length; i++) for(let j = i + 1; j < ps.length; j++) if(ps[i].intersect(ps[j]).volume() > 0.5) bad(tag, 'שני חלקים חודרים זה לזה');
    const g = tabaGroups(m, engine), z = to3MFGroups(g, plan.title); if(z[0] !== 0x50 || g.length !== 1 + Object.keys(m.pieces).length) bad(tag, '3MF: פריטים');
  }
}
// מסמכי מקור: כל מסמך של תוכנית בינוי קיים בריפו, ולכל מסמך כותרת וכתובת
{ const d = read('data/docs/index.json'); if(!d) bad('מסמכי מקור', 'חסר data/docs/index.json');
  else { for(const slug in d.site) for(const x of d.site[slug]){ if(!x.title || !fs.existsSync(path.join(ROOT, x.url))) bad('מסמכי מקור', slug, 'חסר קובץ או כותרת:', x.url); }
    for(const slug in d.taba) for(const x of d.taba[slug]) if(!x.title || !/^https:\/\//.test(x.url)) bad('מסמכי מקור', slug, 'כתובת או כותרת חסרה'); } }
// תוכניות בינוי: לוח אטום אחד, כל בניין גוף אטום אחד, הכול נכנס למשטח, והבניין נכנס לשקע שלו
const sites = (read('data/sites/index.json') || { sites:[] }).sites;
for(const s of sites) for(const pr of PRINTERS.filter(p => ['220', '256', 'x2d-dual'].includes(p.id))){
  engine = await createEngine(Module);
  const m = buildSite(engine, { plan:s, model:read(`data/sites/${s.tik}/model.json`), floors:read(`data/sites/${s.tik}/floors.json`) }, { printer:pr, scale:'auto' }), tag = `${s.slug} ${pr.id} 1:${m.scale}`; n++;
  if(!m.stats.watertight) bad(tag, 'לא אטום');
  if(m.stats.bodies !== 1) bad(tag, 'הלוח אינו גוף אחד:', m.stats.bodies);
  if(m.stats.buildingBodies.some(b => b !== 1)) bad(tag, 'בניין שאינו גוף אחד', m.stats.buildingBodies.join(','));
  if(!m.fits) bad(tag, 'לא נכנס למשטח'); if(!SCALES.includes(m.scale)) bad(tag, 'קנה מידה מחוץ לסולם');
  if(m.solid.boundingBox().min[2] < -1e-6) bad(tag, 'יורד מתחת למשטח');
  if(m.bodies.length !== s.buildings) bad(tag, 'מספר הבניינים', m.bodies.length, 'מול', s.buildings);
  for(const q of m.bodies){ if(m.parts[q].intersect(m.plate).volume() > 0.5) bad(tag, q, 'חודר ללוח: אין מרווח בשקע'); const e = stlClosed(toSTL(engine.mesh(m.parts[q]))); if(e) bad(tag, q, 'STL:', e); }
  { const e = stlClosed(toSTL(engine.mesh(m.plate))); if(e) bad(tag, 'לוח STL:', e); }
  const fs4 = new Set(Object.values(m.meta).map(x => x.f)); if([...fs4].some(f => ![1, 2, 3, 4].includes(f))) bad(tag, 'חלק בלי חוט');
  const g = siteGroups(m, engine), z = to3MFGroups(g, s.title); if(z[0] !== 0x50 || g.length !== 1 + s.buildings) bad(tag, '3MF: פריטים', g.length);
}
console.log(fail ? `נכשלו ${fail} בדיקות` : `עבר: ${n} מודלים, ${plans.length} תוכניות, ${sites.length} תוכניות בינוי, ${nSplit} תב"עות פריקות, ${nColored} עם צבעי ייעוד על הקרקע, ${PRINTERS.length} מדפסות. פרט מזערי ${LIMITS.minFeature} מ"מ.`);
process.exit(fail ? 1 : 0);
