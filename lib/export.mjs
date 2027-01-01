// ייצוא: STL בינארי (גוף אחד), ו-3MF (אותו מודל, מחולק לחלקים לפי ייעוד, לכל חלק צבע המקרא).
// בלי ספריות: ZIP בלי דחיסה, שכל חותך קורא.

/** mesh: { positions, numProp, indices }. מחזיר Uint8Array. */
export function toSTL(mesh, name = 'plan'){
  const { positions:P, numProp:n, indices:I } = mesh, nt = I.length / 3;
  const buf = new ArrayBuffer(84 + nt * 50), dv = new DataView(buf);
  const head = new TextEncoder().encode(('print-twin ' + name).slice(0, 79)); new Uint8Array(buf, 0, 80).set(head);
  dv.setUint32(80, nt, true);
  let o = 84;
  for(let t = 0; t < nt; t++){
    const a = I[t * 3] * n, b = I[t * 3 + 1] * n, c = I[t * 3 + 2] * n;
    const ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1;
    dv.setFloat32(o, nx / l, true); dv.setFloat32(o + 4, ny / l, true); dv.setFloat32(o + 8, nz / l, true); o += 12;
    for(const v of [a, b, c]){ dv.setFloat32(o, P[v], true); dv.setFloat32(o + 4, P[v + 1], true); dv.setFloat32(o + 8, P[v + 2], true); o += 12; }
    o += 2;
  }
  return new Uint8Array(buf);
}

const CRC = (() => { const t = new Uint32Array(256); for(let i = 0; i < 256; i++){ let c = i; for(let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[i] = c >>> 0; } return t; })();
function crc32(u8){ let c = 0xFFFFFFFF; for(let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
/** files: [{ name, data:Uint8Array|string }]. ZIP בלי דחיסה. */
export function zip(files){
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  for(const f of files){
    const data = typeof f.data === 'string' ? enc.encode(f.data) : f.data, name = enc.encode(f.name), crc = crc32(data);
    const h = new DataView(new ArrayBuffer(30));
    h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true); h.setUint32(10, 0x00210000, true);
    h.setUint32(14, crc, true); h.setUint32(18, data.length, true); h.setUint32(22, data.length, true); h.setUint16(26, name.length, true);
    parts.push(new Uint8Array(h.buffer), name, data);
    const c = new DataView(new ArrayBuffer(46));
    c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint32(12, 0x00210000, true);
    c.setUint32(16, crc, true); c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, name.length, true); c.setUint32(42, off, true);
    central.push(new Uint8Array(c.buffer), name);
    off += 30 + name.length + data.length;
  }
  const cs = central.reduce((a, b) => a + b.length, 0), e = new DataView(new ArrayBuffer(22));
  e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true); e.setUint32(12, cs, true); e.setUint32(16, off, true);
  const all = [...parts, ...central, new Uint8Array(e.buffer)], out = new Uint8Array(all.reduce((a, b) => a + b.length, 0));
  let p = 0; for(const a of all){ out.set(a, p); p += a.length; }
  return out;
}

/** parts: [{ name, color:'#rrggbb', mesh }]. אובייקט אחד עם רכיבים, כך שהחותך רואה מודל אחד ומאפשר חוט לכל חלק. */
export function to3MF(parts, title = 'plan'){ return to3MFGroups([{ name:title, parts }], title); }

/** groups: [{ name, parts:[{ name, color, mesh }], move:[x,y,z]? }]. כל קבוצה היא פריט הדפסה נפרד: לוח אחד, וכל בניין לעצמו. */
export function to3MFGroups(groups, title = 'plan'){
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const all = groups.flatMap(g => g.parts);
  let x = `<?xml version="1.0" encoding="UTF-8"?>\n<model unit="millimeter" xml:lang="he" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">\n` +
    ` <metadata name="Title">${esc(title)}</metadata>\n <metadata name="Application">print-twin</metadata>\n <resources>\n  <basematerials id="1">\n`;
  for(const p of all) x += `   <base name="${esc(p.name)}" displaycolor="${p.color.toUpperCase()}FF"/>\n`;
  x += `  </basematerials>\n`;
  const chunks = [x];
  all.forEach((p, i) => {
    const { positions:P, numProp:n, indices:I } = p.mesh, v = [], t = [];
    for(let k = 0; k < P.length; k += n) v.push(`<vertex x="${+P[k].toFixed(4)}" y="${+P[k + 1].toFixed(4)}" z="${+P[k + 2].toFixed(4)}"/>`);
    for(let k = 0; k < I.length; k += 3) t.push(`<triangle v1="${I[k]}" v2="${I[k + 1]}" v3="${I[k + 2]}"/>`);
    chunks.push(`  <object id="${i + 2}" type="model" name="${esc(p.name)}" pid="1" pindex="${i}"><mesh><vertices>${v.join('')}</vertices><triangles>${t.join('')}</triangles></mesh></object>\n`);
  });
  let id = all.length + 2, at = 0; const items = [];
  for(const g of groups){
    chunks.push(`  <object id="${id}" type="model" name="${esc(g.name)}"><components>` + g.parts.map((p, i) => `<component objectid="${at + i + 2}"/>`).join('') + `</components></object>\n`);
    const m = g.move; items.push(`<item objectid="${id}"${m ? ` transform="1 0 0 0 1 0 0 0 1 ${+m[0].toFixed(3)} ${+m[1].toFixed(3)} ${+m[2].toFixed(3)}"` : ''}/>`);
    id++; at += g.parts.length;
  }
  chunks.push(` </resources>\n <build>${items.join('')}</build>\n</model>\n`);
  return zip([
    { name:'[Content_Types].xml', data:`<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/></Types>` },
    { name:'_rels/.rels', data:`<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>` },
    { name:'3D/3dmodel.model', data:chunks.join('') },
  ]);
}
