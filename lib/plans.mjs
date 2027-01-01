// רשימת התוכניות והנפחים שלהן, מתוך שני קובצי התאום של PLANS-GH.
// פורמט נפח: [אינדקס תוכנית, שלב, ייעוד, בסיס מ', גג מ', [x,y,...], מגרש?]. קואורדינטה = origin + v*scale.
const LATIN = { 'תמל':'tamal', 'א':'a', 'ב':'b', 'ג':'c' };
export function planSlug(n){
  return String(n).replace(/[א-ת]+/g, m => LATIN[m] || m.split('').map(c => LATIN[c] || '').join('')).replace(/\/+/g, '-').replace(/[^a-z0-9-]/gi, '').toLowerCase();
}
const SOURCES = [
  { file:'data/renewal-twin.json', group:'renewal', label:'התחדשות עירונית' },
  { file:'data/taba-volumes.json', group:'taba', label:'תב"ע מאושרת' },
];
// קובצי מגרשים שקיימים בריפו, לפי מספר התוכנית
export const LOT_FILES = {
  '112/101/02/3':'data/lots/112-101-02-3-marina.geojson',
  '44/101/02/3':'data/lots/44-101-02-3-riviera.geojson',
  '603-0262121':'data/lots/603-0262121-xplan.geojson',
  '603-0735282':'data/lots/603-0735282-xplan.geojson',
};
/** read(path) מחזיר את ה-JSON של הקובץ (סינכרוני ב-Node, או מפה שנטענה מראש בדפדפן). */
export function loadPlans(read){
  const out = [];
  for(const s of SOURCES){
    const d = read(s.file); if(!d) continue;
    const [ox, oy] = d.origin, k = d.scale, ring = c => { const r = []; for(let i = 0; i < c.length; i += 2) r.push([ox + c[i] * k, oy + c[i + 1] * k]); return r; };
    d.plans.forEach((number, i) => {
      const info = d.info[number] || {};
      const volumes = d.features.filter(f => f[0] === i).map(f => ({ stage:f[1], cat:f[2] || 'unknown', base:+f[3] || 0, top:+f[4] || 0, ring:ring(f[5]), lot:f[6] ?? null }))
        .filter(v => v.top > v.base && v.ring.length >= 3);
      const boundary = d.boundaries.filter(b => b[0] === i).map(b => ring(b[2]));
      const all = [...boundary.flat(), ...volumes.flatMap(v => v.ring)];
      if(!all.length) return;
      const xs = all.map(p => p[0]), ys = all.map(p => p[1]);
      out.push({ number, slug:planSlug(number), title:info.title || number, stage:info.stage || (volumes[0] && volumes[0].stage) || 'unknown',
        units:info.units ?? null, src:info.src || null, missing:info.missing || null, group:s.group, groupLabel:s.label,
        volumes, boundary, bbox:[Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], lotsFile:LOT_FILES[number] || `data/lots/${planSlug(number)}.geojson` });
    });
  }
  return out;
}
export function decodeContext(c){
  if(!c) return null;
  const [ox, oy] = c.origin, k = c.scale, ring = a => { const r = []; for(let i = 0; i < a.length; i += 2) r.push([ox + a[i] * k, oy + a[i + 1] * k]); return r; };
  return { source:c.source, license:c.license, fetched:c.fetched,
    roads:c.roads.map(r => ({ w:r[0], line:ring(r[1]) })), paths:c.paths.map(r => ({ w:r[0], line:ring(r[1]) })),
    water:c.water.map(ring), sea:c.sea.map(ring), green:c.green.map(ring),
    piers:c.piers.map(p => p[0] ? { w:p[0], line:ring(p[1]) } : { ring:ring(p[1]) }),
    buildings:c.buildings.map(b => ({ h:b[0], est:!!b[1], ring:ring(b[2]) })),
    trees:c.trees.map(t => [ox + t[0] * k, oy + t[1] * k]) };
}
