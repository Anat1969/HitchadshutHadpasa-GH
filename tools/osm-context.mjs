#!/usr/bin/env node
// הקשר הקרקע של כל תוכנית מ-OpenStreetMap: כבישים, שבילים, מים, ים, מזחים, מבנים קיימים ועצים.
// שימוש:  node tools/osm-context.mjs            כל התוכניות שעדיין אין להן קובץ
//         node tools/osm-context.mjs --force    מחדש לכולן
//         node tools/osm-context.mjs <slug>...  רק אלה
// הפלט: data/context/<slug>.json. הקואורדינטות שלמים, כמו בקובצי התאום (origin + v*scale).
// המקור: api.openstreetmap.org (map?bbox). הרישיון: ODbL, "© תורמי OpenStreetMap".
// תוכנית שרוחבה מעל MAX_KM לא מקבלת הקשר (הבקשה גדולה מדי, והפרטים ממילא לא מודפסים בקנה המידה שלה).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadPlans } from '../lib/plans.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'data/context');
const MAX_KM = 2.6, PAD_M = 60;
const ORIGIN = [34.6, 31.75], SCALE = 1e-6;
const q = (lng, lat) => [Math.round((lng - ORIGIN[0]) / SCALE), Math.round((lat - ORIGIN[1]) / SCALE)];

// רוחב כביש לפי סוג, במטרים. הערכה: ב-OSM אין רוחב מדוד לרוב הרחובות.
const ROAD_W = { motorway:22, trunk:20, primary:17, secondary:15, tertiary:12, unclassified:9, residential:9, living_street:7,
  service:5, pedestrian:7, track:3, construction:9, motorway_link:8, trunk_link:8, primary_link:8, secondary_link:7, tertiary_link:7 };
const PATH_W = { footway:2.5, path:2.5, cycleway:2.5, steps:2.5 };

function parse(xml){
  const nodes = new Map(), ways = new Map(), rels = [];
  const tagsOf = body => { const t = {}; for(const m of body.matchAll(/<tag k="([^"]*)" v="([^"]*)"/g)) t[m[1]] = m[2]; return t; };
  for(const m of xml.matchAll(/<node id="(\d+)"[^>]*? lat="([-\d.]+)" lon="([-\d.]+)"[^>]*?(\/>|>([\s\S]*?)<\/node>)/g))
    nodes.set(m[1], { lat:+m[2], lng:+m[3], tags: m[5] ? tagsOf(m[5]) : null });
  for(const m of xml.matchAll(/<way id="(\d+)"[^>]*>([\s\S]*?)<\/way>/g)){
    const nd = [...m[2].matchAll(/<nd ref="(\d+)"/g)].map(x => x[1]);
    ways.set(m[1], { nd, tags: tagsOf(m[2]) });
  }
  for(const m of xml.matchAll(/<relation id="(\d+)"[^>]*>([\s\S]*?)<\/relation>/g)){
    const mem = [...m[2].matchAll(/<member type="way" ref="(\d+)" role="([^"]*)"/g)].map(x => ({ ref:x[1], role:x[2] }));
    rels.push({ mem, tags: tagsOf(m[2]) });
  }
  return { nodes, ways, rels };
}

// חיבור קטעי דרך לשרשראות לפי צמתים משותפים
function stitch(lists){
  const segs = lists.map(l => l.slice()), out = [];
  while(segs.length){
    let cur = segs.pop(), grew = true;
    while(grew){
      grew = false;
      for(let i = 0; i < segs.length; i++){
        const s = segs[i], a = cur[0], b = cur[cur.length - 1];
        if(s[0] === b){ cur = cur.concat(s.slice(1)); } else if(s[s.length - 1] === a){ cur = s.concat(cur.slice(1)); }
        else if(s[s.length - 1] === b){ cur = cur.concat(s.slice(0, -1).reverse()); } else if(s[0] === a){ cur = s.slice(1).reverse().concat(cur); }
        else continue;
        segs.splice(i, 1); grew = true; break;
      }
    }
    out.push(cur);
  }
  return out;
}

// הים: קו החוף ב-OSM מכוון כך שהיבשה משמאל והים מימין. סוגרים אותו על מסגרת התיבה, בכיוון השעון.
function seaPolygons(chains, box){
  const [x0, y0, x1, y1] = box, out = [];
  const inside = p => p[0] >= x0 && p[0] <= x1 && p[1] >= y0 && p[1] <= y1;
  const cross = (a, b) => { // נקודת החיתוך של הקטע עם המסגרת (a בחוץ, b בפנים, או להפך)
    let lo = 0, hi = 1; const A = inside(a);
    for(let i = 0; i < 40; i++){ const m = (lo + hi) / 2, p = [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m]; (inside(p) === A) ? lo = m : hi = m; }
    const m = (lo + hi) / 2, p = [a[0] + (b[0] - a[0]) * m, a[1] + (b[1] - a[1]) * m];
    return [Math.min(x1, Math.max(x0, p[0])), Math.min(y1, Math.max(y0, p[1]))];
  };
  // מיקום על היקף המסגרת, בכיוון השעון מהפינה השמאלית העליונה
  const W = x1 - x0, H = y1 - y0, per = 2 * (W + H);
  const pos = p => { const e = 1e-9;
    if(Math.abs(p[1] - y1) < e) return p[0] - x0;
    if(Math.abs(p[0] - x1) < e) return W + (y1 - p[1]);
    if(Math.abs(p[1] - y0) < e) return W + H + (x1 - p[0]);
    return 2 * W + H + (p[1] - y0); };
  const corners = [[x1, y1, W], [x1, y0, W + H], [x0, y0, 2 * W + H], [x0, y1, per]];
  for(const ch of chains){
    if(ch.length > 2 && ch[0][0] === ch[ch.length - 1][0] && ch[0][1] === ch[ch.length - 1][1]) continue; // אי סגור: נשאר יבשה
    // הקטעים שבתוך המסגרת
    let run = null;
    for(let i = 0; i < ch.length; i++){
      const p = ch[i], inn = inside(p);
      if(inn && !run){ run = i > 0 ? [cross(ch[i - 1], p), p] : [p]; }
      else if(inn && run){ run.push(p); }
      else if(!inn && run){ run.push(cross(ch[i - 1], p)); close(run); run = null; }
    }
    if(run) close(run);
  }
  function close(run){
    if(run.length < 2) return;
    const a = pos(run[run.length - 1]); let b = pos(run[0]);
    const poly = run.slice();
    if(b <= a) b += per;
    for(let k = 0; k < 8; k++){ const c = corners[k % 4], cp = c[2] + (k >= 4 ? per : 0); if(cp > a && cp < b) poly.push([c[0], c[1]]); }
    out.push(poly);
  }
  return out;
}

async function fetchBox(box){
  const url = `https://api.openstreetmap.org/api/0.6/map?bbox=${box.map(v => v.toFixed(5)).join(',')}`;
  for(let i = 0; i < 4; i++){
    try{
      const r = await fetch(url, { headers:{ 'User-Agent':'print-twin-context/1.0' } });
      if(r.ok) return await r.text();
      if(r.status === 400) throw new Error('הבקשה גדולה מדי');
    }catch(e){ if(String(e.message).includes('גדולה')) throw e; }
    await new Promise(r => setTimeout(r, 2000 * (i + 1)));
  }
  throw new Error('OSM לא ענה');
}

function build(xml, box){
  const { nodes, ways, rels } = parse(xml);
  const pts = w => w.nd.map(id => nodes.get(id)).filter(Boolean).map(n => [n.lng, n.lat]);
  const flat = ps => ps.flatMap(p => q(p[0], p[1]));
  const closed = w => w.nd.length > 3 && w.nd[0] === w.nd[w.nd.length - 1];
  const ctx = { roads:[], paths:[], water:[], sea:[], piers:[], buildings:[], trees:[], green:[] };
  const height = t => {
    const h = parseFloat(t.height), l = parseFloat(t['building:levels']);
    if(h > 0) return [Math.round(h * 10) / 10, 0];
    if(l > 0) return [Math.round(l * 3.3 * 10) / 10, 0];
    return [t.building === 'apartments' ? 13.2 : 6.6, 1]; // בלי נתון גובה: הערכה
  };
  const inRel = new Set();
  for(const r of rels){
    if(r.tags.type !== 'multipolygon') continue;
    const outer = r.mem.filter(m => m.role !== 'inner').map(m => ways.get(m.ref)).filter(Boolean);
    const rings = stitch(outer.map(w => w.nd)).filter(n => n.length > 3 && n[0] === n[n.length - 1])
      .map(n => n.map(id => nodes.get(id)).filter(Boolean).map(p => [p.lng, p.lat]));
    if(!rings.length) continue;
    const t = r.tags;
    if(t.building){ const [h, est] = height(t); for(const g of rings) ctx.buildings.push([h, est, flat(g)]); r.mem.forEach(m => inRel.add(m.ref)); }
    else if(t.natural === 'water' || t.leisure === 'marina' && t.water) for(const g of rings) ctx.water.push(flat(g));
    else if(t.leisure === 'park' || t.leisure === 'garden' || t.landuse === 'grass') for(const g of rings) ctx.green.push(flat(g));
  }
  const coast = [];
  for(const [id, w] of ways){
    const t = w.tags, p = pts(w);
    if(p.length < 2) continue;
    if(t.natural === 'coastline'){ coast.push(w.nd); continue; }
    if(t.building && closed(w) && !inRel.has(id)){ const [h, est] = height(t); ctx.buildings.push([h, est, flat(p)]); continue; }
    if(t.natural === 'water' && closed(w)){ ctx.water.push(flat(p)); continue; }
    if(t.man_made === 'pier' || t.man_made === 'breakwater' || t.man_made === 'groyne'){
      ctx.piers.push(closed(w) ? [0, flat(p)] : [t.man_made === 'pier' ? 4 : 8, flat(p)]); continue; }
    if((t.leisure === 'park' || t.leisure === 'garden' || t.landuse === 'grass') && closed(w)){ ctx.green.push(flat(p)); continue; }
    if(t.highway && t.area !== 'yes' && t.tunnel !== 'yes'){
      if(ROAD_W[t.highway]) ctx.roads.push([parseFloat(t.width) > 0 ? parseFloat(t.width) : ROAD_W[t.highway], flat(p)]);
      else if(PATH_W[t.highway]) ctx.paths.push([PATH_W[t.highway], flat(p)]);
    }
  }
  for(const n of nodes.values()) if(n.tags && n.tags.natural === 'tree') ctx.trees.push(q(n.lng, n.lat));
  const chains = stitch(coast).map(c => c.map(id => nodes.get(id)).filter(Boolean).map(n => [n.lng, n.lat]));
  ctx.sea = seaPolygons(chains, box).map(flat);
  return ctx;
}

const args = process.argv.slice(2), force = args.includes('--force'), only = args.filter(a => !a.startsWith('--'));
const plans = loadPlans(p => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8')));
fs.mkdirSync(OUT, { recursive:true });
for(const p of plans){
  if(only.length && !only.includes(p.slug)) continue;
  const file = path.join(OUT, p.slug + '.json');
  if(!force && !only.length && fs.existsSync(file)) continue;
  const [x0, y0, x1, y1] = p.bbox, mLat = 1 / 110900, mLng = 1 / (111320 * Math.cos(y0 * Math.PI / 180));
  const km = Math.max((x1 - x0) / mLng, (y1 - y0) / mLat) / 1000;
  if(km > MAX_KM){ console.log(p.slug, 'דילוג: רוחב', km.toFixed(1), 'ק"מ'); continue; }
  const box = [x0 - PAD_M * mLng, y0 - PAD_M * mLat, x1 + PAD_M * mLng, y1 + PAD_M * mLat];
  try{
    const ctx = build(await fetchBox(box), box);
    const out = { source:'OpenStreetMap (api.openstreetmap.org)', license:'ODbL, © תורמי OpenStreetMap', fetched:new Date().toISOString().slice(0, 10),
      origin:ORIGIN, scale:SCALE, bbox:box.map(v => +v.toFixed(6)), ...ctx };
    fs.writeFileSync(file, JSON.stringify(out));
    console.log(p.slug, 'כבישים', ctx.roads.length, 'שבילים', ctx.paths.length, 'מים', ctx.water.length, 'ים', ctx.sea.length,
      'מזחים', ctx.piers.length, 'מבנים', ctx.buildings.length, 'עצים', ctx.trees.length);
  }catch(e){ console.log(p.slug, 'נכשל:', e.message); }
  await new Promise(r => setTimeout(r, 1200));
}
