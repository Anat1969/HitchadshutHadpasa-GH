// מנוע ההדפסה: מתוכנית (נפחים, קו כחול, מגרשים והקשר קרקע) לגוף אטום אחד, במילימטרים.
// רץ ב-Node ובדפדפן. הגאומטריה נבנית ב-Manifold, ולכן הפלט סגור ובלי חפיפות, ואין צורך בתיקון בחותך.
import { GROUND, FRAME_MARGIN, RIDGE_W, REAL, ROOF, LIMITS, ESTIMATE, BED_MARGIN, SCALES, tilesFor, detailsAt } from './print-standard.mjs';

const R = Math.PI / 180;
const rot = (p, c, s) => [p[0] * c - p[1] * s, p[0] * s + p[1] * c];

/** הזווית שבה המלבן החוסם קטן ביותר ביחס למשטח. */
export function bestAngle(pts, printer){
  let best = { a:0, f:Infinity };
  const bx = printer.x - 2 * BED_MARGIN, by = printer.y - 2 * BED_MARGIN;
  for(let a = 0; a < 180; a += 3){
    const c = Math.cos(a * R), s = Math.sin(a * R); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for(const p of pts){ const q = rot(p, c, s); if(q[0] < x0) x0 = q[0]; if(q[0] > x1) x1 = q[0]; if(q[1] < y0) y0 = q[1]; if(q[1] > y1) y1 = q[1]; }
    const f = Math.max((x1 - x0) / bx, (y1 - y0) / by) - (a === 0 ? 0.03 : 0); // בשוויון, צפון למעלה עדיף
    if(f < best.f) best = { a, f, w:x1 - x0, h:y1 - y0 };
  }
  return best;
}

// ספרות וסימנים בקווים, לתווית שבתחתית. כל תו על רשת של 4 על 7.
const SEG = { a:[0,6,4,6], b:[4,6,4,3], c:[4,3,4,0], d:[0,0,4,0], e:[0,0,0,3], f:[0,3,0,6], g:[0,3,4,3] };
const DIG = { 0:'abcdef', 1:'bc', 2:'abged', 3:'abgcd', 4:'fgbc', 5:'afgcd', 6:'afgedc', 7:'abc', 8:'abcdefg', 9:'abcdfg' };
function glyph(ch){
  if(DIG[ch]) return DIG[ch].split('').map(k => SEG[k]);
  if(ch === '-') return [SEG.g];
  if(ch === '/') return [[0.5, 0, 3.5, 6]];
  if(ch === ':') return [[2, 1.2, 2, 1.8], [2, 4.2, 2, 4.8]];
  if(ch === '.') return [[2, 0, 2, 0.6]];
  return [];
}

/** משם הייעוד במגרש לקטגוריה של התקן. שם שלא מזוהה מחזיר null: לא צובעים מה שלא מבינים. */
export function lotCat(name){
  let n = String(name || '').replace(/['"׳]/g, '').trim(); if(!n) return null;
  const par = n.match(/\(([^)]+)\)\s*$/); if(par && /דרך|פתוח/.test(par[1])) n = par[1];   // "חניון (שטח ציבורי פתוח)": הייעוד בסוגריים
  if(/פתוח|פארק|גן ציבורי|ככר|כיכר/.test(n)) return 'open';
  if(/דרך|שביל|מסיל/.test(n)) return 'road';
  if(/מגורים|דיור/.test(n)) return /מסחר|תעסוקה/.test(n) ? 'mixed' : 'residential';
  if(/מסחר|עירוני מעורב/.test(n)) return 'commerce';
  if(/מבנים ומוסדות ציבור|בנייני ציבור/.test(n)) return 'public';
  if(/תעסוקה/.test(n)) return 'employment';
  if(/תעשי/.test(n)) return 'industry';
  if(/מלונ|תייר/.test(n)) return 'hotel';
  return null;
}
const LOT_ORDER = ['residential', 'mixed', 'commerce', 'employment', 'industry', 'hotel', 'public', 'open', 'road'];
export const SPLIT = { maxPieces:60, minPiece:3, socket:0.8, clear:0.15, pinR:0.8, pinH:1.0, holeR:0.95, holeH:1.3 };   // מודל פריק: מפלס תחתית השקע, מרווח, ופין בין חלקים שעומדים זה על זה

export async function createEngine(Module, opts = {}){
  const wasm = await Module(opts);
  wasm.setup();
  const { Manifold, CrossSection } = wasm;
  const CS = (polys) => new CrossSection(polys, 'NonZero');
  const EMPTY = () => new CrossSection([], 'NonZero');
  const unionCS = (list) => list.length ? list.reduce((a, b) => a.add(b)) : EMPTY();
  // צירוף רשימה ארוכה בעץ, כדי שלא ייבנה שרוך של אלפי פעולות
  const unionAll = (list) => { let l = list.filter(Boolean); if(!l.length) return null;
    while(l.length > 1){ const n = []; for(let i = 0; i < l.length; i += 8) n.push(Manifold.union(l.slice(i, i + 8))); l = n; } return l[0]; };
  const prism = (cs, z0, z1) => (cs.isEmpty() || z1 - z0 < 1e-6) ? null : cs.extrude(z1 - z0).translate([0, 0, z0]);
  const strokeCS = (line, w) => { // קו עם רוחב: מלבן לכל קטע ועיגול לכל צומת
    const parts = [];
    for(let i = 0; i < line.length - 1; i++){
      const a = line[i], b = line[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy); if(L < 1e-6) continue;
      const nx = -dy / L * w / 2, ny = dx / L * w / 2;
      parts.push([[a[0] + nx, a[1] + ny], [a[0] - nx, a[1] - ny], [b[0] - nx, b[1] - ny], [b[0] + nx, b[1] + ny]]);
    }
    if(!parts.length) return EMPTY();
    const body = CS(parts.map(orient));
    const dots = line.slice(1, -1).map(p => CrossSection.circle(w / 2, 8).translate(p));
    return dots.length ? body.add(unionCS(dots)) : body;
  };
  function orient(ring){ let a = 0; for(let i = 0; i < ring.length; i++){ const p = ring[i], q = ring[(i + 1) % ring.length]; a += p[0] * q[1] - q[0] * p[1]; } return a < 0 ? ring.slice().reverse() : ring; }
  const clean = ring => { const r = ring.slice(); if(r.length > 1 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) r.pop(); return orient(r); };
  const poly = rings => { const l = rings.map(clean).filter(r => r.length >= 3); return l.length ? unionCS(l.map(r => CS([r]))) : EMPTY(); };

  /**
   * plan: מ-loadPlans. ctx: מ-decodeContext, או null. lots: GeoJSON של מגרשים, או null.
   * o: { printer, scale:'auto'|מספר, state:'planned'|'existing', rotate:true, label:true }
   */
  function build(plan, ctx, lots, o){
    const printer = o.printer, notes = [];
    // 1. מטרים מקומיים סביב מרכז התוכנית
    const [bx0, by0, bx1, by1] = plan.bbox, lng0 = (bx0 + bx1) / 2, lat0 = (by0 + by1) / 2;
    const mx = 111320 * Math.cos(lat0 * R), my = 110900;
    const toM = p => [(p[0] - lng0) * mx, (p[1] - lat0) * my];
    const blueM = plan.boundary.map(r => r.map(toM));
    const outlineM = [...blueM, ...plan.volumes.map(v => v.ring.map(toM))];   // גם נפח שחורג מהקו הכחול נכנס למסגרת
    // 2. סיבוב וקנה מידה
    const fit = o.rotate === false ? { a:0 } : bestAngle(outlineM.flat(), printer);
    const ca = Math.cos(fit.a * R), sa = Math.sin(fit.a * R);
    const pm = outlineM.flat().map(p => rot(p, ca, sa)), xs = pm.map(p => p[0]), ys = pm.map(p => p[1]);
    const wM = Math.max(...xs) - Math.min(...xs), hM = Math.max(...ys) - Math.min(...ys);
    const cxM = (Math.max(...xs) + Math.min(...xs)) / 2, cyM = (Math.max(...ys) + Math.min(...ys)) / 2;
    const topM = Math.max(0, ...plan.volumes.map(v => v.top));
    // הגדול ביותר בסולם שנכנס למשטח ולגובה המדפסת, כולל שולי הלוח
    const X = printer.x - 2 * BED_MARGIN, Y = printer.y - 2 * BED_MARGIN, pad = 2 * FRAME_MARGIN + 0.5;
    const auto = SCALES.find(S => { const w = wM * 1000 / S + pad, h = hM * 1000 / S + pad, z = GROUND.land + topM * 1000 / S + 1.5;
      return z <= printer.z && ((w <= X && h <= Y) || (w <= Y && h <= X)); }) || SCALES[SCALES.length - 1];
    const scale = o.scale && o.scale !== 'auto' ? +o.scale : auto;
    const k = 1000 / scale;                       // מ"מ למטר
    const T = p => { const m = toM(p), q = rot(m, ca, sa); return [(q[0] - cxM) * k, (q[1] - cyM) * k]; };
    const ring = r => r.map(T);
    const det = detailsAt(scale);

    // 3. מסגרת הלוח: הקו הכחול ועוד שוליים
    const blue = poly(plan.boundary.map(ring));
    const volsCS = poly(plan.volumes.map(v => ring(v.ring)));
    // הלוח: המעטפת הקמורה של הקו הכחול והנפחים, ועוד שוליים. כך גם תוכנית בכמה חלקים נשארת גוף אחד, וההקשר שביניהם מודפס.
    let frame = blue.add(volsCS).hull().offset(FRAME_MARGIN, 'Round', 2, 24).simplify(0.05);
    const fb = frame.bounds(), W = fb.max[0] - fb.min[0], H = fb.max[1] - fb.min[1];

    // 4. הקרקע במפלסים. כל מפלס הוא מנסרה מהתחתית, ולכן הצירוף תמיד מלא.
    const g = GROUND, parts = {}, used = [];
    const within = cs => cs.intersect(frame);
    let water = EMPTY(), roads = EMPTY(), lotCS = EMPTY(), hasCtx = !!ctx;
    if(ctx){
      water = within(poly([...ctx.sea, ...ctx.water].map(ring)));
      const piers = unionCS(ctx.piers.map(p => p.ring ? poly([ring(p.ring)]) : strokeCS(ring(p.line), Math.max(p.w * k, LIMITS.minFeature))));
      water = water.subtract(piers);
      const lines = ctx.roads.map(r => strokeCS(ring(r.line), Math.max(r.w * k, LIMITS.minFeature)));
      if(det.paths) for(const r of ctx.paths) lines.push(strokeCS(ring(r.line), Math.max(r.w * k, LIMITS.minFeature)));
      roads = within(unionCS(lines)).subtract(water);
      used.push('ground'); if(det.paths && ctx.paths.length) used.push('paths');
    } else notes.push('אין נתוני קרקע לתוכנית הזו: הלוח חלק, בלי כבישים.');
    const planned = o.state !== 'existing';
    const blueRidge = plan.boundary.length ? blue.offset(RIDGE_W / 2, 'Miter').subtract(blue.offset(-RIDGE_W / 2, 'Miter')) : EMPTY();
    // המגרשים: לכל ייעוד צבע משלו, לפי שם הייעוד בתשריט. מגרש בלי שם ייעוד מורם בלי צבע, כמו קודם.
    const lotByCat = {}, plain = [], unknownUses = new Set(); let lotsAll = EMPTY(); const lotCats = {};
    if(lots && lots.features){
      for(const f of lots.features){ const gm = f.geometry; if(!gm) continue;
        const ps = gm.type === 'Polygon' ? [gm.coordinates] : gm.type === 'MultiPolygon' ? gm.coordinates : [], rs = ps.map(p => ring(p[0]));
        const name = f.properties && (f.properties.use || f.properties.mavat_name), cat = planned ? lotCat(name) : null;
        if(cat) (lotByCat[cat] = lotByCat[cat] || []).push(...rs); else { plain.push(...rs); if(name && planned) unknownUses.add(name); } }
      for(const cat of LOT_ORDER){ if(!lotByCat[cat]) continue;
        const cs = within(poly(lotByCat[cat])).subtract(water).subtract(lotsAll).subtract(blueRidge).offset(-0.2, 'Square').offset(0.18, 'Square'); if(cs.isEmpty()) continue;
        lotsAll = lotsAll.add(cs); lotCats[cat] = cs; }
      lotCS = within(poly(plain)).offset(-LIMITS.nozzle / 2, 'Miter').subtract(water).subtract(lotsAll);
      if(Object.keys(lotCats).length) used.push('lotuse');
      if(unknownUses.size) notes.push(`ייעודים שלא זוהו, ולכן לא נצבעו: ${[...unknownUses].join(', ')}.`);
    }
    roads = roads.subtract(lotsAll);
    const land = frame.subtract(water), ground = land.subtract(roads).subtract(lotsAll);
    const groundParts = [prism(ground, 0, g.land), prism(lotCS, 0, g.lot)];
    if(plan.boundary.length){ groundParts.push(prism(blueRidge.subtract(lotsAll), 0, g.ridge)); used.push('blue'); }
    parts.ground = unionAll(groundParts);
    parts.water = prism(water, 0, g.water);
    parts.roads = prism(roads, 0, g.road);
    const lotH = cat => cat === 'road' ? g.road : cat === 'open' ? g.land : g.lot;
    for(const cat in lotCats) parts['lot:' + cat] = prism(lotCats[cat], 0, lotH(cat));
    // הגוף לקובץ בצבע אחד: משטח בסיס מלא, וכל אזור מורחב במאית מילימטר אל שכניו. כך אין סדק בין שני אזורים שהגבול שלהם כמעט חופף.
    const grow = cs => within(cs.offset(0.01, 'Square'));
    const bed = [prism(frame, 0, g.water), prism(grow(ground), 0, g.land), prism(grow(roads), 0, g.road), prism(grow(lotCS), 0, g.lot),
      plan.boundary.length ? prism(grow(blueRidge.subtract(lotsAll)), 0, g.ridge) : null, ...Object.keys(lotCats).map(cat => prism(grow(lotCats[cat]), 0, lotH(cat)))].filter(Boolean);
    const isBed = q => q === 'ground' || q === 'water' || q === 'roads' || q.startsWith('lot:');
    const zG = cs => g.land;                      // המבנים עומדים על מפלס הקרקע

    // 5. נפחי התוכנית
    const vols = planned ? plan.volumes : [];
    const byCat = {}, planFoot = [], recs = [];
    const fitsBed = (W <= X && H <= Y) || (W <= Y && H <= X), split = !!o.split && planned && vols.length > 0 && vols.length <= SPLIT.maxPieces && fitsBed;
    let roofsUsed = false, floorsUsed = false, baysUsed = false, floating = 0;
    const floorMm = REAL.floor * k, bayMm = REAL.bay * k;
    const raw = vols.map(v => poly([ring(v.ring)]).simplify(0.02).offset(0.01, 'Miter')), rawClear = split ? raw.map(c => c.offset(SPLIT.clear, 'Miter')) : []; let overlapCut = 0, fused = 0;
    for(const [vi, v] of vols.entries()){
      // הרחבה של מאית מילימטר: שני בניינים שנוגעים רק בפינה מתמזגים, ולא נשארת צלע משותפת לארבעה משולשים
      let fp = raw[vi];
      // מודל פריק: נפחים שחופפים בנתוני המקור באותו גובה. הגבוה מקבל את המקום, והנמוך נחתך סביבו, עם מרווח. כך כל חלק נשלף לבדו.
      if(split){ const hi = unionCS(vols.map((u, j) => j !== vi && (u.top > v.top || (u.top === v.top && j < vi)) && Math.min(u.top, v.top) - Math.max(u.base, v.base) > 1 ? rawClear[j] : null).filter(Boolean));
        const cut = hi.isEmpty() ? fp : fp.subtract(hi);
        if(fp.area() - cut.area() > 0.05){ if(fp.area() - cut.area() > 1) overlapCut++; fp = cut.offset(-0.3, 'Miter').offset(0.3, 'Miter'); } }
      if(fp.isEmpty()) continue;
      planFoot.push(fp);
      // נפח שמתחיל בגובה נשען על הנפח שמתחתיו. בלי נפח מתחתיו הוא מורד לקרקע, כי גוף מרחף לא מודפס.
      let lifted = v.base > 0;
      if(lifted){ const under = unionCS(vols.filter(u => u !== v && u.base < v.base && u.top >= v.base - 0.5).map(u => poly([ring(u.ring)])));
        if(fp.intersect(under).area() < fp.area() * 0.5){ lifted = false; floating++; } }
      const z1 = zG() + v.top * k, zb = lifted ? zG() + v.base * k : 0;
      let m = prism(fp, lifted ? zb - 0.8 : 0, z1); if(!m) continue;
      const b = fp.bounds(), minW = Math.min(b.max[0] - b.min[0], b.max[1] - b.min[1]);
      const cuts = [];
      const zStart = lifted ? zb : zG();
      const core = fp.offset(-0.3, 'Miter'), thick = core.offset(0.36, 'Miter');   // רק במקום שהבניין עבה מספיק, כדי שחריץ לא ינתק אגף דק
      // קווי קומות: חריץ היקפי בכל מפלס
      if(det.floors && minW >= 3 && z1 - zStart > floorMm * 1.5){
        const band = fp.subtract(core).intersect(thick);
        if(!band.isEmpty()){ const one = band.extrude(0.3);
          for(let z = zStart + floorMm; z < z1 - floorMm * 0.6; z += floorMm) cuts.push(one.translate([0, 0, z - 0.15])); floorsUsed = true; }
      }
      // חלוקת חזית: חריץ אנכי בכל מפתח
      if(det.bays && minW >= 4 && z1 - zStart > 2){
        const marks = [];
        for(const pg of fp.toPolygons()) for(let i = 0; i < pg.length; i++){
          const a = pg[i], c = pg[(i + 1) % pg.length], dx = c[0] - a[0], dy = c[1] - a[1], L = Math.hypot(dx, dy);
          const n = Math.floor(L / bayMm); if(n < 2) continue;
          for(let j = 1; j < n; j++){ const t = j / n, x = a[0] + dx * t, y = a[1] + dy * t, ux = dx / L * 0.3, uy = dy / L * 0.3, vx = -uy, vy = ux;
            marks.push([[x - ux - vx, y - uy - vy], [x + ux - vx, y + uy - vy], [x + ux + vx, y + uy + vy], [x - ux + vx, y - uy + vy]]); }
        }
        if(marks.length){ cuts.push(prism(unionCS(marks.map(r => CS([orient(r)]))).intersect(thick), zStart + Math.min(floorMm, 1.2), z1 - 0.6)); baysUsed = true; }
      }
      // חתימת גג לפי ייעוד
      const roof = (ROOF[v.cat] || ROOF.unknown).kind;
      if(minW >= 4 && roof !== 'flat'){
        if(roof === 'parapet'){ const inner = fp.offset(-LIMITS.minWall, 'Miter'); if(!inner.isEmpty()){ cuts.push(prism(inner, z1 - 0.4, z1 + 0.01)); roofsUsed = true; } }
        if(roof === 'crown'){ const inner = fp.offset(-1.0, 'Miter'); if(!inner.isEmpty()){ m = m.add(prism(inner, z1 - 0.01, z1 + 0.8)); roofsUsed = true; } }
        if(roof === 'hip'){ const c = [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2];
          const hgt = Math.min(1.2, minW * 0.25); // שיפוע של 45 מעלות לכל היותר
          const sx = Math.max(0.1, 1 - 2 * hgt / (b.max[0] - b.min[0])), sy = Math.max(0.1, 1 - 2 * hgt / (b.max[1] - b.min[1]));
          m = m.add(fp.translate([-c[0], -c[1]]).extrude(hgt, 0, 0, [sx, sy]).translate([c[0], c[1], z1 - 0.01])); roofsUsed = true; }
      }
      const cut = unionAll(cuts.filter(Boolean)); if(cut) m = m.subtract(cut);
      (byCat[v.cat] = byCat[v.cat] || []).push(m); recs.push({ v, fp, m, lifted, zb, z1, minW });
    }
    if(!split) for(const c in byCat) parts['use:' + c] = unionAll(byCat[c]);
    if(vols.length) used.push('volumes'); if(roofsUsed) used.push('roofs'); if(floorsUsed) used.push('floors'); if(baysUsed) used.push('bays');
    if(floating) notes.push(`${floating} נפחים שמתחילים בגובה, בלי נפח מתחתיהם, הורדו לקרקע כדי שיודפסו.`);
    if(planned && !vols.length) notes.push('לתוכנית הזו אין עדיין נפחים: מודפסים הקרקע והקו הכחול בלבד.');

    // 6. הקיים: מבנים שאינם על שטח שהתוכנית בונה עליו
    const planCS = unionCS(planFoot);
    if(ctx && ctx.buildings.length){
      const ex = []; let est = 0;
      for(const bd of ctx.buildings){
        let fp = within(poly([ring(bd.ring)])); if(fp.isEmpty()) continue;
        if(planned){ const a0 = fp.area(); fp = fp.subtract(planCS.offset(0.2, 'Miter')); if(fp.area() < a0 * 0.5) continue; fp = fp.offset(-0.2, 'Miter').offset(0.2, 'Miter'); }
        if(fp.isEmpty() || fp.area() < LIMITS.minFeature * LIMITS.minFeature) continue;
        ex.push(prism(fp.offset(0.01, 'Miter'), 0, zG() + Math.max(bd.h * k, LIMITS.minRelief))); if(bd.est) est++;
      }
      if(ex.length){ parts.existing = unionAll(ex); if(est) notes.push(`ל-${est} מבנים קיימים אין גובה ב-OpenStreetMap: הגובה הוערך.`); }
    }
    // 7. עצים
    if(ctx && det.trees && ctx.trees.length){
      const r0 = REAL.treeCrown * k / 2, hT = REAL.treeHeight * k, blocked = planCS.add(water), inner = frame.offset(-r0 - 0.5, 'Miter');
      const cones = [];
      for(const t of ctx.trees){ const p = T(t), dot = CrossSection.circle(r0, 8).translate(p);
        if(dot.subtract(inner).area() > 1e-4) continue;                    // לא על שפת הלוח
        if(dot.intersect(blocked).area() > dot.area() * 0.2) continue;     // לא בתוך בניין מתוכנן או במים
        // החרוט יוצא מתוך הלוח, כדי שיתמזג איתו גם כשהעץ עומד על שביל נמוך
        cones.push(Manifold.cylinder(hT + zG() - 0.5, r0, Math.min(0.25, r0 / 2), 8).translate([p[0], p[1], 0.5])); }
      if(cones.length){ parts.trees = unionAll(cones); used.push('trees'); }
    }

    // 7ב. מודל פריק לפי ייעודים: שקע בלוח לכל נפח שעומד על הקרקע, וכל נפח הוא חלק נשלף. נפח שעומד על נפח אחר מקבל פין.
    const plateKeys = Object.keys(parts).filter(q => parts[q]), pieces = {}; let loose = 0, plate = null;
    if(split){
      // חלק צר משלושה מילימטרים קטן מכדי לאחוז בו: הוא נשאר קבוע בלוח, וכך גם מה שעומד עליו
      for(const r of recs) r.fix = r.minW < SPLIT.minPiece;
      for(const r of recs.filter(x => x.lifted && !x.fix)) if(recs.some(u => u.fix && u !== r && u.z1 <= r.zb + 0.5 && u.fp.intersect(r.fp).area() > 0.3 * r.fp.area())) r.fix = true;
      { const fx = {}; for(const r of recs.filter(x => x.fix)){ (fx['fix:' + r.v.cat] = fx['fix:' + r.v.cat] || []).push(r.m); fused++; }
        for(const q in fx){ parts[q] = unionAll(fx[q]); plateKeys.push(q); } }
      const free = recs.filter(r => !r.fix);
      const sockets = unionCS(free.filter(r => !r.lifted).map(r => r.fp.offset(SPLIT.clear, 'Miter'))), hole = prism(sockets, SPLIT.socket, 2000);
      for(const q of plateKeys) parts[q] = parts[q].subtract(hole);
      plate = unionAll([...bed, ...plateKeys.filter(q => !isBed(q)).map(q => parts[q])]).subtract(hole);
      for(const r of free) r.body = r.m.trimByPlane([0, 0, 1], r.lifted ? r.zb : SPLIT.socket + 0.05);
      for(const r of free.filter(x => x.lifted)){
        const low = free.filter(u => u !== r && u.z1 <= r.zb + 0.5 && u.z1 >= r.zb - 0.5 && u.fp.intersect(r.fp).area() > 0.3 * r.fp.area());
        for(const u of low) u.body = u.body.subtract(prism(r.fp.offset(SPLIT.clear, 'Miter'), r.zb, 2000));   // חתימת הגג של התחתון לא נכנסת לעליון
        const u = low[0], both = u ? u.fp.intersect(r.fp).offset(-0.6, 'Miter') : EMPTY(), spot = both.isEmpty() ? null : findSpot(both, 2 * SPLIT.holeR + 2, 2 * SPLIT.holeR + 2);
        if(!spot){ loose++; continue; }
        u.body = u.body.add(Manifold.cylinder(SPLIT.pinH + 0.05, SPLIT.pinR, SPLIT.pinR, 16).translate([spot[0], spot[1], r.zb - 0.05]));
        r.body = r.body.subtract(Manifold.cylinder(SPLIT.holeH + 0.05, SPLIT.holeR, SPLIT.holeR, 16).translate([spot[0], spot[1], r.zb - 0.05]));
      }
      if(overlapCut) notes.push(`${overlapCut} נפחים חופפים בנתוני התוכנית. הנמוך נחתך סביב הגבוה, כדי שכל חלק יישלף לבדו.`);
      for(const r of free){ const d = r.body.decompose().filter(x => x.volume() > 2); if(!d.length) continue;   // בלי רסיסים
        (pieces['use:' + r.v.cat] = pieces['use:' + r.v.cat] || []).push(d.length === 1 ? d[0] : unionAll(d)); }
      for(const q in pieces) parts[q] = unionAll(pieces[q]);
      used.push('split');
      if(fused) notes.push(`${fused} נפחים צרים מ-${SPLIT.minPiece} מ"מ נשארים קבועים בלוח, בצבע הייעוד.`);
      if(loose) notes.push(`${loose} חלקים עליונים צרים מכדי לקבל פין: הם מונחים על החלק שמתחתם.`);
    } else if(o.split && planned && vols.length > SPLIT.maxPieces) notes.push(`בתוכנית ${vols.length} נפחים, יותר מ-${SPLIT.maxPieces}: המודל הוא גוף אחד, כי כל כך הרבה חלקים קטנים לא מעשיים להרכבה.`);
    else if(o.split && planned && vols.length && !fitsBed) notes.push('המודל גדול מהמשטח, ולכן הוא גוף אחד באריחים. מודל פריק נבנה כשהלוח נכנס למשטח.');

    // 8. התווית בתחתית: מספר התוכנית, קנה מידה, סרגל וחץ צפון. חרוטה בעומק שתי שכבות, במראה.
    for(const key in parts) if(!parts[key]) delete parts[key];
    let solid = split ? unionAll([plate, ...Object.values(pieces).flat()]) : unionAll([...bed, ...Object.keys(parts).filter(q => !isBed(q)).map(q => parts[q])]);
    if(o.label !== false){
      let done = false;
      for(const u of [0.9, 0.7, 0.55]){
        const lab = labelCS(plan.number, scale, k, fit.a, u), lb = lab.bounds(), lw = lb.max[0] - lb.min[0], lh = lb.max[1] - lb.min[1];
        if(o.debug) console.log('label', u, lw.toFixed(1), lh.toFixed(1), 'frame', frame.area().toFixed(0), JSON.stringify(frame.bounds()), frame.numContour());
        const spot = findSpot(frame, lw + 2, lh + 2); if(!spot) continue;
        const eng = lab.translate([spot[0] - (lb.min[0] + lb.max[0]) / 2, spot[1] - (lb.min[1] + lb.max[1]) / 2]);
        const cut = prism(eng, -0.01, LIMITS.minRelief); for(const key in parts) parts[key] = parts[key].subtract(cut);
        solid = solid.subtract(cut); if(plate) plate = plate.subtract(cut); used.push('label'); done = true; break;
      }
      if(!done) notes.push('אין מקום לתווית בתחתית בקנה המידה הזה.');
    }

    // 9. מידות ואומדן
    // רסיס בלי נפח, שנשאר מחיבור של שני אזורים שהגבול שלהם כמעט חופף, לא נכנס לקובץ
    const clean = m => { const d = m.decompose(); return d.length > 1 ? unionAll(d.filter(x => x.volume() > 0.01)) : m; };
    if(split) plate = clean(plate); else solid = clean(solid);
    const bb = solid.boundingBox(), size = [bb.max[0] - bb.min[0], bb.max[1] - bb.min[1], bb.max[2] - bb.min[2]];
    const bedX = printer.x - 2 * BED_MARGIN, bedY = printer.y - 2 * BED_MARGIN;
    const fits = (size[0] <= bedX && size[1] <= bedY) || (size[0] <= bedY && size[1] <= bedX);
    const tiles = fits ? { nx:1, ny:1 } : tilesFor(size[0], size[1], printer);
    if(size[2] > printer.z) notes.push(`גובה המודל ${size[2].toFixed(0)} מ"מ, מעל גובה המדפסת (${printer.z}).`);
    const vol = solid.volume(), area = solid.surfaceArea();
    const shell = Math.min(vol, area * 0.85), usedMm3 = shell + (vol - shell) * 0.08;
    const grams = usedMm3 / 1000 * ESTIMATE.density, hours = usedMm3 / ESTIMATE.flow * ESTIMATE.overhead / 3600;
    return { plan, toMM:T, split, plateKeys, pieces, plate, scale, autoScale:auto, angle:fit.a, k, size, fits, tiles, parts, solid, used, notes, hasCtx,
      realSize:[wM, hM], stats:{ volumeCm3:vol / 1000, grams, hours, meters:grams * ESTIMATE.filamentPerKg / 1000, tris:solid.numTri(), bodies:(plate || solid).decompose().length, split, pieces:Object.values(pieces).reduce((a, l) => a + l.length, 0), pieceBodies:Object.values(pieces).flat().map(b => b.decompose().length),
        watertight: solid.status() === 'NoError' || solid.status() === 0 || (solid.status() && solid.status().value === 0), genus:solid.genus() } };
  }

  // מקום לתווית: מרכז המסגרת, ואם לא נכנס, סריקה ברשת
  function findSpot(frame, w, h){
    const b = frame.bounds(), inner = frame.offset(-1.5, 'Miter');
    const fitsAt = (x, y) => { const r = CS([[[x - w / 2, y - h / 2], [x + w / 2, y - h / 2], [x + w / 2, y + h / 2], [x - w / 2, y + h / 2]]]); return r.subtract(inner).area() < 1e-3; };
    const cx = (b.min[0] + b.max[0]) / 2, cy = (b.min[1] + b.max[1]) / 2;
    if(fitsAt(cx, cy)) return [cx, cy];
    const n = 18; let best = null, bd = Infinity;
    for(let i = 1; i < n; i++) for(let j = 1; j < n; j++){ const x = b.min[0] + (b.max[0] - b.min[0]) * i / n, y = b.min[1] + (b.max[1] - b.min[1]) * j / n;
      const d = Math.hypot(x - cx, y - cy); if(d < bd && fitsAt(x, y)){ bd = d; best = [x, y]; } }
    return best;
  }
  function labelCS(number, scale, k, angle, u = 0.9){
    const sw = Math.max(0.5, 0.7 * u / 0.9), shapes = [];
    const text = (s, x0, y0) => { let x = x0; for(const ch of String(s)){ for(const sg of glyph(ch)) shapes.push(strokeCS([[x + sg[0] * u, y0 + sg[1] * u], [x + sg[2] * u, y0 + sg[3] * u]], sw)); x += 5.6 * u; } return x; };
    const num = String(number).replace(/[^0-9/.\-]/g, '').replace(/^[\/-]+/, '');
    text(num, 0, 9); const xe = text('1:' + scale, 0, 0);
    // סרגל: אורך עגול במציאות שקרוב ל-25 מ"מ
    const real = [10, 20, 50, 100, 200, 500, 1000, 2000, 5000].reduce((a, b) => Math.abs(b * k - 25) < Math.abs(a * k - 25) ? b : a), L = real * k;
    shapes.push(strokeCS([[0, -4], [L, -4]], sw), strokeCS([[0, -5.2], [0, -2.8]], sw), strokeCS([[L, -5.2], [L, -2.8]], sw), strokeCS([[L / 2, -4.8], [L / 2, -3.2]], sw));
    text(real, L + 2.5, -7);
    // חץ צפון, מסובב לפי סיבוב המודל
    const ax = Math.max(xe, L) + 16, ay = 3, c = Math.cos((90 + angle) * R), s = Math.sin((90 + angle) * R), al = 7;
    const tip = [ax + c * al, ay + s * al], tail = [ax - c * al, ay - s * al], wing = 3.2;
    shapes.push(strokeCS([tail, tip], sw), strokeCS([tip, [tip[0] - c * wing - s * wing * 0.6, tip[1] - s * wing + c * wing * 0.6]], sw),
      strokeCS([tip, [tip[0] - c * wing + s * wing * 0.6, tip[1] - s * wing - c * wing * 0.6]], sw));
    const all = unionCS(shapes);
    return all.mirror([1, 0]); // נקרא מלמטה
  }

  /** חיתוך לאריחים, לפי המשטח. מחזיר רשימה של { ix, iy, solid }. */
  function tile(model, printer){
    const { nx, ny } = model.tiles; if(nx * ny === 1) return [{ ix:0, iy:0, solid:model.solid }];
    const b = model.solid.boundingBox(), dx = (b.max[0] - b.min[0]) / nx, dy = (b.max[1] - b.min[1]) / ny, out = [];
    for(let i = 0; i < nx; i++) for(let j = 0; j < ny; j++){
      const box = Manifold.cube([dx, dy, b.max[2] - b.min[2] + 2]).translate([b.min[0] + i * dx, b.min[1] + j * dy, b.min[2] - 1]);
      const s = model.solid.intersect(box); if(s.numTri() > 0) out.push({ ix:i, iy:j, solid:s });
    }
    return out;
  }
  const mesh = m => { const g = m.getMesh(); return { positions:g.vertProperties, numProp:g.numProp, indices:g.triVerts }; };
  // כלי הגאומטריה, למנוע תוכנית הבינוי (site-engine)
  const h = { Manifold, CrossSection, CS, EMPTY, unionCS, unionAll, prism, strokeCS, poly, labelCS, findSpot };
  return { build, tile, mesh, wasm, h };
}
