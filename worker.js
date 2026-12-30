// העובד: בונה את הגוף ברקע, כדי שהמסך לא ייתקע. מחזיר רשתות לתצוגה, וקבצים להורדה.
import Module from './vendor/manifold.js';
import { createEngine } from './lib/print-engine.mjs';
import { loadPlans, decodeContext } from './lib/plans.mjs';
import { toSTL, to3MF, zip } from './lib/export.mjs';
import { PRINTERS } from './lib/print-standard.mjs';
import { partList } from './lib/parts.mjs';

const get = async p => { try{ const r = await fetch(new URL(p, import.meta.url)); return r.ok ? await r.json() : null; }catch(e){ return null; } };
let ready = null, plans = [], engine = null, last = null;
const cache = new Map();
const newEngine = () => createEngine(Module, { locateFile:() => new URL('vendor/manifold.wasm', import.meta.url).href });
async function init(){
  const [a, b] = await Promise.all([get('data/renewal-twin.json'), get('data/taba-volumes.json')]);
  const files = { 'data/renewal-twin.json':a, 'data/taba-volumes.json':b };
  plans = loadPlans(p => files[p]);
  return plans.map(p => ({ number:p.number, slug:p.slug, title:p.title, stage:p.stage, units:p.units, src:p.src, missing:p.missing, group:p.group, groupLabel:p.groupLabel, volumes:p.volumes.length }));
}
async function extras(plan){
  if(!cache.has(plan.slug)) cache.set(plan.slug, { ctx:decodeContext(await get(`data/context/${plan.slug}.json`)), lots:plan.lotsFile ? await get(plan.lotsFile) : null });
  return cache.get(plan.slug);
}
self.onmessage = async e => {
  const { id, type, o } = e.data;
  try{
    if(type === 'init'){ ready = ready || init(); return self.postMessage({ id, plans:await ready }); }
    await ready;
    if(type === 'build'){
      const plan = plans.find(p => p.slug === o.slug), x = await extras(plan), printer = PRINTERS.find(p => p.id === o.printer);
      engine = await newEngine();   // מופע חדש לכל בנייה: הזיכרון של הקודמת משתחרר
      const m = engine.build(plan, x.ctx, x.lots, { printer, scale:o.scale, state:o.state });
      last = { m, printer, o };
      const parts = partList(m, engine).map(p => ({ key:p.key, name:p.name, color:p.color, positions:p.mesh.positions, numProp:p.mesh.numProp, indices:p.mesh.indices }));
      return self.postMessage({ id, model:{ scale:m.scale, autoScale:m.autoScale, angle:m.angle, size:m.size, fits:m.fits, tiles:m.tiles, used:m.used, notes:m.notes, stats:m.stats,
        hasCtx:m.hasCtx, realSize:m.realSize, context:x.ctx ? { source:x.ctx.source, fetched:x.ctx.fetched, license:x.ctx.license } : null }, parts });
    }
    if(type === 'file' && last){
      const { m, printer } = last, name = `${m.plan.slug}-1-${m.scale}`;
      if(o.format === '3mf') return self.postMessage({ id, name:name + '.3mf', bytes:to3MF(partList(m, engine), `${m.plan.title} 1:${m.scale}`) });
      const tiles = engine.tile(m, printer);
      if(tiles.length === 1) return self.postMessage({ id, name:name + '.stl', bytes:toSTL(engine.mesh(m.solid), m.plan.number) });
      return self.postMessage({ id, name:name + '-tiles.zip', bytes:zip(tiles.map(t => ({ name:`${name}-${t.ix + 1}-${t.iy + 1}.stl`, data:toSTL(engine.mesh(t.solid), m.plan.number) }))) });
    }
  }catch(err){ self.postMessage({ id, error:String(err && err.message || err) }); }
};
