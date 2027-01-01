// מנוע תוכנית הבינוי: מהמודל של תוכנית הפיתוח (PLANS-GH, layers/<תיק>) ללוח פיתוח צבעוני ובניינים נשלפים.
// הלוח: גוף אטום אחד, שכל חומר בו הוא חלק נפרד (חוט נפרד). כל בניין: גוף אטום משלו, שיושב בשקע.
import { LIMITS, ESTIMATE, BED_MARGIN, SCALES } from './print-standard.mjs';
import { bestAngle } from './print-engine.mjs';
import { PLATE, SURFACES, GROUND_USES, MARKS, TREES, BUILDING, SWAP, ZONE_MIN, ZONE_CLOSE } from './site-standard.mjs';

const R = Math.PI / 180;
const ring = a => { const r = []; for(let i = 0; i + 1 < a.length; i += 2) r.push([a[i] / 10, a[i + 1] / 10]); return r; };   // המודל בדצימטרים

/** site: { plan:{ number, slug, title, tik }, model, floors }. o: { printer, scale:'auto'|מספר, label } */
export function buildSite(engine, site, o){
  const { Manifold, CrossSection, CS, EMPTY, unionCS, unionAll, prism, strokeCS, poly, labelCS, findSpot } = engine.h;
  const M = site.model, F = site.floors, printer = o.printer, notes = [], used = [], meta = {}, parts = {};
  const S = M.surf || {}, L = M.lines || {}, O = M.obj || {};
  // שכבות: כל אזור, סימון ועץ הוא שכבה שאפשר לכבות. פרט קטן (detail) כבוי עד שמדליקים אותו.
  const want = o.layers || {}, layers = [];
  const on = (key, def) => key in want ? !!want[key] : !def.detail;
  const items = def => (def.from || [def.key]).flatMap(q => S[q] || []);

  // 1. מסגרת, סיבוב וקנה מידה. המסגרת: המגרשים ועוד רצועת רחוב, בתוך תחום השרטוט.
  const plots = (L.plot || []).map(ring).filter(r => r.length >= 3);
  const tops = (F.buildings || []).map(b => (b.roof ? b.roof.y + b.roof.h : b.top) || 0), topM = Math.max(0, ...tops);
  const fit = bestAngle(plots.flat(), printer), ca = Math.cos(fit.a * R), sa = Math.sin(fit.a * R);
  const wM = fit.w + 2 * PLATE.frame, hM = fit.h + 2 * PLATE.frame;
  const bx = printer.x - 2 * BED_MARGIN, by = printer.y - 2 * BED_MARGIN;
  const ok = s => { const w = wM * 1000 / s, h = hM * 1000 / s, z = topM * 1000 / s + PLATE.top; return ((w <= bx && h <= by) || (w <= by && h <= bx)) && z <= printer.z; };
  const auto = SCALES.find(ok) || SCALES[SCALES.length - 1];
  const scale = o.scale && o.scale !== 'auto' ? +o.scale : auto, k = 1000 / scale;
  const rp = plots.flat().map(p => [p[0] * ca - p[1] * sa, p[0] * sa + p[1] * ca]);
  const cx = (Math.min(...rp.map(p => p[0])) + Math.max(...rp.map(p => p[0]))) / 2, cy = (Math.min(...rp.map(p => p[1])) + Math.max(...rp.map(p => p[1]))) / 2;
  const T = p => [(p[0] * ca - p[1] * sa - cx) * k, (p[0] * sa + p[1] * ca - cy) * k];
  const TR = r => r.map(T);
  const [b0, b1, b2, b3] = M.bbox, drawn = poly([TR([[b0, b1], [b2, b1], [b2, b3], [b0, b3]])]);
  const frame = poly(plots.map(TR)).hull().offset(PLATE.frame * k, 'Round', 2, 24).intersect(drawn).simplify(0.05);
  const within = cs => cs.intersect(frame);
  // בלי רצועות דקות מ-0.4 מ"מ: הן חוזרות לקרקע. ההחזרה קטנה במאית: שני משטחים שנוגעים בפינה נפרדים, ואין צלע משותפת לארבעה משולשים
  const tidy = cs => cs.offset(-0.2, 'Square').offset(0.18, 'Square');
  const zTop = PLATE.top, zIn = PLATE.inlay, zUn = PLATE.under;
  // אזור נקי: טלאים סמוכים מתאחדים, ורסיס קטן מהמזערי חוזר לריצוף
  const close = cs => cs.offset(ZONE_CLOSE, 'Square').offset(-ZONE_CLOSE, 'Square');
  const big = cs => { const d = cs.decompose().filter(c => c.area() >= ZONE_MIN); return d.length ? unionCS(d) : EMPTY(); };

  // 2. הבניינים. קבוצה לכל בניין (מגדל ואגף יחד), והשקע שלה בלוח.
  const foots = (M.foot || []).map(a => poly([TR(ring(a))]));
  const planCS = id => { const p = F.plans && F.plans[id]; return p && p.env ? poly([TR(ring(p.env))]).simplify(0.02) : EMPTY(); };
  const groups = new Map();
  for(const b of F.buildings || []){ const g = String(b.id).replace(/\d+$/, ''); if(!groups.has(g)) groups.set(g, []); groups.get(g).push(b); }
  const zf = y => zTop + y * k;
  let sockets = EMPTY(), footAll = EMPTY(), annex = EMPTY(), filled = 0, floorsUsed = false, opensUsed = false, opens = 0; const bodies = [], picks = [];
  for(const [g, list] of groups){
    const envs = list.map(b => planCS(b.floors[0].plan)), envU = unionCS(envs);
    if(envU.isEmpty()) continue;
    let foot = unionCS(foots.filter(f => f.intersect(envU).area() > 0.05));
    if(foot.isEmpty()) foot = envU;
    if(envU.subtract(foot).area() > 0.02 * envU.area()) filled++;
    let ground = tidy(foot.add(envU)).offset(0.01, 'Miter');          // קומה שבולטת מעל הקרקע ממולאת, כדי להדפיס בלי תומכות
    { const comps = ground.decompose(), tot = ground.area(), small = comps.filter(c => c.area() < 0.05 * tot);      // מבנה קטן ומנותק נשאר על הלוח, ולא נשלף
      if(small.length){ annex = annex.add(unionCS(small)); ground = unionCS(comps.filter(c => c.area() >= 0.05 * tot)); } }
    footAll = footAll.add(foot.intersect(ground)); sockets = sockets.add(ground.offset(PLATE.clear, 'Miter'));
    const solids = [prism(ground, zIn, zf(list[0].floors[0].y))], cuts = [];
    for(const b of list){
      // מקטעים של קומות רצופות עם אותה תוכנית
      let i = 0;
      while(i < b.floors.length){
        let j = i; while(j + 1 < b.floors.length && b.floors[j + 1].plan === b.floors[i].plan) j++;
        const cs = planCS(b.floors[i].plan), y0 = b.floors[i].y, y1 = b.floors[j].y + b.floors[j].h;
        if(!cs.isEmpty()){
          solids.push(prism(cs, zf(y0) - 0.05, zf(y1)));
          const inner = cs.offset(-BUILDING.grooveD, 'Miter'), band = inner.isEmpty() ? null : cs.subtract(inner);
          for(let f = i; f <= j && band; f++) if(b.floors[f].h * k >= BUILDING.floorMin){ cuts.push(prism(band, zf(b.floors[f].y) - BUILDING.grooveH / 2, zf(b.floors[f].y) + BUILDING.grooveH / 2)); floorsUsed = true; }
          const P = F.plans[b.floors[i].plan];
          for(const s of (P.open || [])){ const a = T([s[0] / 10, s[1] / 10]), c = T([s[2] / 10, s[3] / 10]);
            if(Math.hypot(c[0] - a[0], c[1] - a[1]) < BUILDING.openMin) continue;
            cuts.push(prism(strokeCS([a, c], 2 * BUILDING.grooveD), zf(y0) + 0.3, zf(y1) - 0.3)); opens++; opensUsed = true; }
        }
        i = j + 1;
      }
      if(b.roof){ const cs = planCS(b.roof.plan); if(!cs.isEmpty()) solids.push(prism(cs, zf(b.roof.y) - 0.05, zf(b.roof.y + b.roof.h))); }
    }
    let body = unionAll(solids); const cut = unionAll(cuts); if(cut) body = body.subtract(cut);
    const key = 'bld:' + g; parts[key] = body; bodies.push(key);
    meta[key] = { name:`${BUILDING.name} ${g}`, color:BUILDING.color, f:BUILDING.f, group:key, label:list.map(b => b.label).filter(Boolean).join(', '), lots:[...new Set(list.map(b => b.lot).filter(v => v != null))] };
    picks.push({ key, name:`${BUILDING.name} ${g}`, label:meta[key].label, lots:meta[key].lots, rings:ground.toPolygons().map(r => r.map(p => [p[0], p[1]])) });
  }
  if(bodies.length) used.push('sockets', 'massing');
  if(floorsUsed) used.push('floors'); if(opensUsed) used.push('openings');
  if(filled) notes.push(`ב-${filled} בניינים קומה בולטת מעל קומת הקרקע. היא מולאה עד הקרקע, כדי להדפיס בלי תומכות.`);

  // 3. עצים: גזע וצמרת, בסיבוב פרופיל. שיפוע הצמרת 45 מעלות, בלי תומכות.
  let stems = EMPTY(), crowns = EMPTY(), treeCount = 0;
  const inner = frame.offset(-1.2, 'Miter');
  for(const def of TREES){
    const list = on(def.key, def) ? (O[def.key] || []) : [], made = [], rs = 0.45, hs = zTop - zIn + 0.8;
    if((O[def.key] || []).length) layers.push({ key:def.key, name:def.name, color:def.color, f:def.f, kind:'tree', on:on(def.key, def), count:(O[def.key] || []).length });
    for(const t of list){ if(!Array.isArray(t) || typeof t[0] !== 'number') continue;
      const p = T(t), Rr = Math.max(0.8, (t[2] || 2.5) * k); if(2 * Rr < 1.6) continue;
      const dot = CrossSection.circle(Rr, 10).translate(p);
      if(dot.subtract(inner).area() > 1e-4 || dot.intersect(sockets).area() > 1e-4) continue;
      const h1 = hs + (Rr - rs), prof = CS([[[0, 0], [rs, 0], [rs, hs], [Rr, h1], [Rr, h1 + 0.5 * Rr], [0.45 * Rr, h1 + 1.1 * Rr], [0, h1 + 1.1 * Rr]]]);
      made.push(Manifold.revolve(prof, 10).translate([p[0], p[1], zIn]));
      stems = stems.add(CrossSection.circle(rs, 10).translate(p)); crowns = crowns.add(dot); }
    if(made.length){ parts[def.key] = unionAll(made); meta[def.key] = { name:def.name, color:def.color, f:def.f, group:'plate', count:made.length }; treeCount += made.length; }
  }
  if(treeCount) used.push('trees');

  // 4. סימונים: ריהוט ותשתית, בגודל מזערי מודפס
  let marksCS = EMPTY(), inCS = EMPTY(); const markParts = [], inParts = [];
  const free = inner.subtract(sockets).subtract(crowns).subtract(annex), footIn = footAll.offset(-0.2, 'Miter');
  for(const def of MARKS){
    if((O[def.key] || []).length) layers.push({ key:def.key, name:def.name, color:def.color, f:def.f, kind:'mark', on:on(def.key, def), count:(O[def.key] || []).length });
    const list = on(def.key, def) ? (O[def.key] || []) : [], shapes = [], inShapes = [];
    for(const t of list){ if(!Array.isArray(t) || typeof t[0] !== 'number') continue;
      let cs;
      if(def.shape === 'circle') cs = CrossSection.circle(0.5, 10).translate(T(t));
      else { const min = def.shape === 'square' ? 1.0 : LIMITS.minFeature, w = Math.max((t[2] || 0), min / k) / 2, h = Math.max((t[3] || 0), min / k) / 2, a = def.shape === 'box' ? (t[4] || 0) : 0, c = Math.cos(a), s = Math.sin(a);
        cs = poly([TR([[-w, -h], [w, -h], [w, h], [-w, h]].map(q => [t[0] + q[0] * c - q[1] * s, t[1] + q[0] * s + q[1] * c]))]); }
      if(CrossSection.circle(0.05, 6).translate(T(t)).intersect(footIn).area() > 0){ inShapes.push(cs.intersect(footIn)); continue; }   // בתוך הבניין: שיבוץ בתחתית השקע
      if(cs.subtract(free).area() > cs.area() * 0.5) continue;
      shapes.push(cs.intersect(free)); }
    if(inShapes.length){ const c = unionCS(inShapes).subtract(inCS); if(!c.isEmpty()){ inCS = inCS.add(c); inParts.push([def, c, inShapes.length]); } }
    if(!shapes.length) continue;
    const cs = unionCS(shapes).subtract(marksCS); if(cs.isEmpty()) continue;
    marksCS = marksCS.add(cs); markParts.push([def, cs, shapes.length]);
  }

  // 5. המשטחים, לפי סדר העדיפות. מה שנלקח לא ניתן שוב.
  const lowwall = within(unionCS((L.lowwall || []).map(a => strokeCS(TR(ring(a)), LIMITS.minFeature)))).subtract(sockets).subtract(marksCS).subtract(stems);
  annex = within(annex).subtract(sockets);
  let taken = sockets.add(marksCS).add(stems).add(lowwall).add(annex);
  const take = cs => { const c = big(tidy(within(cs).subtract(taken))); if(!c.isEmpty()) taken = taken.add(c); return c; };
  const solidOnly = m => { if(!m) return m; const d = m.decompose(); return d.length > 1 ? unionAll(d.filter(x => x.volume() > 1e-3)) : m; };   // בלי רסיסים בנפח אפס
  const add = (key, m, info) => { m = solidOnly(m); if(m && m.numTri() > 0){ parts[key] = m; meta[key] = { group:'plate', ...info }; } };
  for(const def of SURFACES){
    const its = items(def); if(!its.length) continue;
    const L0 = { key:def.key, name:def.name, color:def.color, f:def.f, kind:'zone', on:on(def.key, def), area:0 }; layers.push(L0);
    if(!L0.on) continue;
    const cs = big(take(close(poly(its.map(it => TR(ring(it[1])))))));
    if(cs.isEmpty()){ L0.small = true; continue; }
    L0.area = cs.area() / (k * k);
    add(def.key, prism(cs, zIn, def.raised ? zTop + PLATE.rise : def.z), { name:def.name, color:def.color, f:def.f, area:L0.area });
  }
  if(Object.keys(parts).some(q => meta[q].group === 'plate' && !TREES.some(t => t.key === q))) used.push('surfaces');
  if(parts.fire) used.push('fire'); if(parts.pergola) used.push('shade');
  for(const [def, cs, n] of markParts) add('mark:' + def.key, prism(cs, zIn, zTop + def.rise), { name:def.name, color:def.color, f:def.f, count:n });
  if(markParts.length) used.push('marks');

  // 6. שימושי קומת הקרקע, בתחתית השקע
  let usesCS = inCS;
  for(const [def, cs, n] of inParts) add('in:' + def.key, prism(cs, zUn, zIn), { name:def.name + ' (בקומת הקרקע)', color:def.color, f:def.f, count:n });
  for(const def of GROUND_USES){ const its = items(def); if(!its.length) continue;
    const L0 = { key:def.key, name:def.name, color:def.color, f:def.f, kind:'use', on:on(def.key, def), area:0 }; layers.push(L0); if(!L0.on) continue;
    const cs = big(tidy(close(poly(its.map(it => TR(ring(it[1]))))).intersect(footAll.offset(-0.2, 'Miter')).subtract(usesCS))); if(cs.isEmpty()){ L0.small = true; continue; }
    usesCS = usesCS.add(cs); L0.area = cs.area() / (k * k); add('use:' + def.key, prism(cs, zUn, zIn), { name:def.name, color:def.color, f:def.f }); }
  if(!usesCS.isEmpty()) used.push('uses');

  // 7. הקרקע: מה שנשאר. בלוח אחד עם כל השיבוצים.
  let ground = unionAll([prism(frame, 0, zUn), prism(frame.subtract(usesCS), zUn, zIn), prism(frame.subtract(taken), zIn, zTop), prism(lowwall.add(annex), zIn, zTop + PLATE.rise)]);
  if(!annex.isEmpty()) notes.push('מבנה קטן ומנותק בקומת הקרקע נשאר על הלוח, כגוש נמוך.');
  if(o.label !== false){
    let done = false;
    for(const u of [0.9, 0.7, 0.55]){ const lab = labelCS(site.plan.number, scale, k, fit.a, u), lb = lab.bounds(), lw = lb.max[0] - lb.min[0], lh = lb.max[1] - lb.min[1];
      const spot = findSpot(frame, lw + 2, lh + 2); if(!spot) continue;
      ground = ground.subtract(prism(lab.translate([spot[0] - (lb.min[0] + lb.max[0]) / 2, spot[1] - (lb.min[1] + lb.max[1]) / 2]), -0.01, LIMITS.minRelief)); used.push('label'); done = true; break; }
    if(!done) notes.push('אין מקום לתווית בתחתית בקנה המידה הזה.');
  }
  parts.ground = solidOnly(ground); meta.ground = { name:'ריצוף', color:'#f2f0ea', f:1, group:'plate' };

  // 7ב. נפחי התב"ע באותו מקום ובאותו קנה מידה: להשוואה במסך בלבד, לא להדפסה
  const ghost = {}, ghostMeta = {}; let ghostOut = 0;
  for(const v of (site.taba && site.taba.volumes) || []){
    const cs = poly([TR(v.ring)]); if(cs.isEmpty()) continue;
    if(cs.intersect(frame).area() < 0.5 * cs.area()){ ghostOut++; continue; }
    const key = 'taba:' + v.cat, body = prism(cs, zTop + v.base * k, zTop + v.top * k);
    ghost[key] = ghost[key] ? ghost[key].add(body) : body; ghostMeta[key] = { cat:v.cat };
    picks.push({ key, taba:true, cat:v.cat, lots:[v.lot], rings:cs.toPolygons().map(r => r.map(p => [p[0], p[1]])), base:v.base, top:v.top });
  }
  // 8. מידות, בדיקות ואומדן
  const plateKeys = Object.keys(parts).filter(q => meta[q].group === 'plate');
  const plate = solidOnly(unionAll(plateKeys.map(q => parts[q]))), solid = unionAll(Object.values(parts));
  const bb = solid.boundingBox(), size = [bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]];
  const fits = ((size[0] <= bx && size[1] <= by) || (size[0] <= by && size[1] <= bx)) && size[2] <= printer.z;
  if(!fits) notes.push('המודל גדול מהמשטח בקנה המידה הזה. אריחים לתוכנית בינוי עוד לא נבנו: בחרו קנה מידה קטן יותר.');
  const good = m => { const s = m.status(); return s === 'NoError' || s === 0 || (s && s.value === 0); };
  const est = m => { const vol = m.volume(), area = m.surfaceArea(), shell = Math.min(vol, area * 0.85), mm3 = shell + (vol - shell) * 0.08; return { vol, mm3 }; };
  const eP = est(plate), eB = bodies.map(q => est(parts[q])), mm3 = eP.mm3 + eB.reduce((a, b) => a + b.mm3, 0), grams = mm3 / 1000 * ESTIMATE.density;
  // החלפות חוט בלוח: בכל שכבה, מספר החוטים פחות אחד. הבניינים מודפסים בנפרד, בחוט אחד.
  let swaps = 0; { const rng = plateKeys.map(q => { const b = parts[q].boundingBox(); return [b.min[2], b.max[2], meta[q].f]; });
    for(let z = LIMITS.layer / 2; z < plate.boundingBox().max[2]; z += LIMITS.layer){ const fs = new Set(rng.filter(r => r[0] < z && r[1] > z).map(r => r[2])); swaps += Math.max(0, fs.size - 1); } }
  const filaments = [1, 2, 3, 4].map(f => ({ f, parts:Object.keys(parts).filter(q => meta[q].f === f).map(q => meta[q].name) })).filter(x => x.parts.length);
  return { plan:site.plan, kind:'site', layers, picks, ghost, ghostMeta, ghostOut, frameRings:frame.toPolygons().map(r => r.map(p => [p[0], p[1]])), scale, autoScale:auto, angle:fit.a, k, size, fits, tiles:{ nx:1, ny:1 }, parts, meta, solid, plate, bodies, used, notes, hasCtx:false,
    realSize:[wM, hM], filaments, swaps, counts:{ trees:treeCount, opens, marks:markParts.reduce((a, m) => a + m[2], 0), buildings:bodies.length },
    stats:{ volumeCm3:(eP.vol + eB.reduce((a, b) => a + b.vol, 0)) / 1000, grams, plateGrams:eP.mm3 / 1000 * ESTIMATE.density, hours:(mm3 / ESTIMATE.flow * ESTIMATE.overhead + swaps * SWAP.seconds) / 3600, purgeGrams:swaps * SWAP.grams, swaps,
      meters:grams * ESTIMATE.filamentPerKg / 1000, tris:solid.numTri(), bodies:plate.decompose().length, pieces:1 + bodies.length,
      buildingBodies:bodies.map(q => parts[q].decompose().length), watertight:Object.values(parts).every(good) && good(plate), genus:plate.genus() } };
}
