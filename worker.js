// העובד: בונה את הגוף ברקע, כדי שהמסך לא ייתקע. מחזיר רשתות לתצוגה, וקבצים להורדה.
import Module from './vendor/manifold.js';
import { createEngine } from './lib/print-engine.mjs';
import { loadPlans, decodeContext } from './lib/plans.mjs';
import { toSTL, to3MF, zip } from './lib/export.mjs';
import { PRINTERS } from './lib/print-standard.mjs';
import { partList, siteGroups, tabaGroups } from './lib/parts.mjs';
import { lotCat } from './lib/print-engine.mjs';
import { buildSite } from './lib/site-engine.mjs';
import { to3MFGroups } from './lib/export.mjs';
import { wgsToItm } from './lib/itm.mjs';
import { landUseColor, landUseLabel } from './standard/urban-standard.mjs';

const get = async p => { try{ const r = await fetch(new URL(p, import.meta.url)); return r.ok ? await r.json() : null; }catch(e){ return null; } };
let ready = null, plans = [], engine = null, last = null, sites = null, rightsIndex = {};
// טבלה 5 של התוכנית: הזכויות לכל תא שטח. נטענת פעם אחת לתוכנית.
const rightsCache = new Map();
async function rights(slug){ if(!rightsIndex[slug]) return null; if(!rightsCache.has(slug)) rightsCache.set(slug, await get(`data/table5/${slug}.json`)); return rightsCache.get(slug); }
const flat = m => ({ positions:m.positions, numProp:m.numProp, indices:m.indices });
const cache = new Map();
const newEngine = () => createEngine(Module, { locateFile:() => new URL('vendor/manifold.wasm', import.meta.url).href });
async function init(){
  const [a, b] = await Promise.all([get('data/renewal-twin.json'), get('data/taba-volumes.json')]);
  const files = { 'data/renewal-twin.json':a, 'data/taba-volumes.json':b };
  plans = loadPlans(p => files[p]);
  sites = (await get('data/sites/index.json')) || { sites:[], byTaba:{} };
  rightsIndex = (await get('data/table5/index.json')) || {};
  const first = [];
  for(const s of sites.sites) first.push({ kind:'site', number:s.number, slug:s.slug, title:s.title, stage:s.status, units:null, src:s.source, missing:null, group:'site', groupLabel:'תוכניות בינוי', volumes:[], tik:s.tik, taba:s.taba, buildings:s.buildings });
  plans = [...first, ...plans];   // תוכניות הבינוי ראשונות ברשימה
  return plans.map(p => ({ kind:p.kind || 'taba', taba:p.taba || null, buildings:p.buildings || 0, related:p.kind === 'site' ? [] : (sites.byTaba[p.number] || []), number:p.number, slug:p.slug, title:p.title, stage:p.stage, units:p.units, src:p.src, missing:p.missing, group:p.group, groupLabel:p.groupLabel, volumes:p.volumes.length }));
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
      const plan = plans.find(p => p.slug === o.slug), printer = PRINTERS.find(p => p.id === o.printer), x = plan.kind === 'site' ? null : await extras(plan);
      engine = await newEngine();   // מופע חדש לכל בנייה: הזיכרון של הקודמת משתחרר
      if(plan.kind === 'site'){
        if(!cache.has(plan.slug)) cache.set(plan.slug, { model:await get(`data/sites/${plan.tik}/model.json`), floors:await get(`data/sites/${plan.tik}/floors.json`) });
        const d = cache.get(plan.slug), tp = plans.find(q => q.kind !== 'site' && q.number === plan.taba);
        // נפחי התב"ע, ברשת של תוכנית הבינוי: להשוואה במסך
        const taba = tp ? { volumes:tp.volumes.map(v => ({ cat:v.cat, base:v.base, top:v.top, lot:v.lot, ring:v.ring.map(q => { const [E, N] = wgsToItm(q[0], q[1]); return [E - d.model.e0, N - d.model.n0]; }) })) } : null;
        const m = buildSite(engine, { plan, model:d.model, floors:d.floors, taba }, { printer, scale:o.scale, layers:o.layers || {} });
        last = { m, printer, o };
        const parts = partList(m, engine).map(p => ({ key:p.key, name:p.name, color:p.color, f:p.f, group:p.group, ...flat(p.mesh) }));
        const ghost = Object.entries(m.ghost).map(([key, g]) => ({ key, group:'taba', name:landUseLabel(m.ghostMeta[key].cat), color:landUseColor(m.ghostMeta[key].cat), ...flat(engine.mesh(g)) }));
        return self.postMessage({ id, model:{ kind:'site', scale:m.scale, autoScale:m.autoScale, angle:m.angle, size:m.size, fits:m.fits, tiles:m.tiles, used:m.used, notes:m.notes, stats:m.stats,
          hasCtx:false, realSize:m.realSize, context:null, filaments:m.filaments, counts:m.counts, swaps:m.swaps, layers:m.layers, picks:m.picks, frame:m.frameRings, ghostOut:m.ghostOut,
          rights:tp ? await rights(tp.slug) : null, tabaNumber:plan.taba }, parts, ghost });
      }
      const m = engine.build(plan, x.ctx, x.lots, { printer, scale:o.scale, state:o.state, split:o.split !== false });
      last = { m, printer, o };
      const parts = partList(m, engine).map(p => ({ key:p.key, name:p.name, color:p.color, positions:p.mesh.positions, numProp:p.mesh.numProp, indices:p.mesh.indices }));
      return self.postMessage({ id, model:{ scale:m.scale, autoScale:m.autoScale, angle:m.angle, size:m.size, fits:m.fits, tiles:m.tiles, used:m.used, notes:m.notes, stats:m.stats,
        hasCtx:m.hasCtx, realSize:m.realSize, split:m.split, lotNotes:[], context:x.ctx ? { source:x.ctx.source, fetched:x.ctx.fetched, license:x.ctx.license } : null,
        picks:o.state === 'existing' ? [] : plan.volumes.map(v => ({ key:'use:' + v.cat, cat:v.cat, lots:[v.lot], base:v.base, top:v.top, rings:[v.ring.map(m.toMM)] })).concat(o.state === 'existing' || !x.lots ? [] : x.lots.features.filter(f => f.geometry && lotCat(f.properties.use || f.properties.mavat_name)).flatMap(f => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates).map(pg => ({ key:'lot:' + lotCat(f.properties.use || f.properties.mavat_name), name:f.properties.use || f.properties.mavat_name, lots:[f.properties.lot ?? f.properties.num ?? null], rings:[pg[0].map(m.toMM)] })))), rights:await rights(plan.slug), tabaNumber:plan.number }, parts });
    }
    if(type === 'file' && last){
      const { m, printer } = last, name = `${m.plan.slug}-1-${m.scale}`;
      if(m.kind === 'site'){
        if(o.format === '3mf') return self.postMessage({ id, name:name + '.3mf', bytes:to3MFGroups(siteGroups(m, engine), `${m.plan.title} ${m.plan.number} 1:${m.scale}`) });
        return self.postMessage({ id, name:name + '-stl.zip', bytes:zip([{ name:`${name}-luach.stl`, data:toSTL(engine.mesh(m.plate), m.plan.number) },
          ...m.bodies.map((q, i) => ({ name:`${name}-binyan-${i + 1}.stl`, data:toSTL(engine.mesh(m.parts[q]), m.plan.number) }))]) });
      }
      if(m.split){ const g = tabaGroups(m, engine);
        if(o.format === '3mf') return self.postMessage({ id, name:name + '.3mf', bytes:to3MFGroups(g, `${m.plan.title} ${m.plan.number} 1:${m.scale}`) });
        return self.postMessage({ id, name:name + '-stl.zip', bytes:zip([{ name:`${name}-luach.stl`, data:toSTL(engine.mesh(m.plate), m.plan.number) }, ...g.slice(1).map(x => ({ name:`${name}-${x.key.slice(4)}.stl`, data:toSTL(x.parts[0].mesh, m.plan.number) }))]) }); }
      if(o.format === '3mf') return self.postMessage({ id, name:name + '.3mf', bytes:to3MF(partList(m, engine), `${m.plan.title} 1:${m.scale}`) });
      const tiles = engine.tile(m, printer);
      if(tiles.length === 1) return self.postMessage({ id, name:name + '.stl', bytes:toSTL(engine.mesh(m.solid), m.plan.number) });
      return self.postMessage({ id, name:name + '-tiles.zip', bytes:zip(tiles.map(t => ({ name:`${name}-${t.ix + 1}-${t.iy + 1}.stl`, data:toSTL(engine.mesh(t.solid), m.plan.number) }))) });
    }
  }catch(err){ self.postMessage({ id, error:String(err && err.message || err) }); }
};
