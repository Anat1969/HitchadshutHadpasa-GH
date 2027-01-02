// המסך: בחירת תוכנית, מדפסת וקנה מידה, תצוגה מקדימה, והורדה.
import * as T from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { applyOrbit, BLUE_LINE } from './standard/urban-standard.mjs';
import { PRINTERS, DEFAULT_PRINTER, SCALES, DETAILS, NOT_PRINTED, SLICER, ROOF, GROUND, LIMITS, VERSION } from './lib/print-standard.mjs';
import { landUseLabel } from './standard/urban-standard.mjs';
import { SITE_DETAILS, SITE_NOT_PRINTED, SITE_LEFT_OUT, FILAMENTS, PLATE } from './lib/site-standard.mjs';
import { landUseColor } from './standard/urban-standard.mjs';

const $ = id => document.getElementById(id);
const worker = new Worker('./worker.js', { type:'module' });
let seq = 0; const waiting = new Map();
worker.onmessage = e => { const w = waiting.get(e.data.id); if(w){ waiting.delete(e.data.id); e.data.error ? w.no(new Error(e.data.error)) : w.ok(e.data); } };
const ask = (type, o) => new Promise((ok, no) => { const id = ++seq; waiting.set(id, { ok, no }); worker.postMessage({ id, type, o }); });

const url = new URLSearchParams(location.search);
const S = { slug:url.get('plan') || '', printer:url.get('printer') || DEFAULT_PRINTER, scale:url.get('scale') || 'auto', state:url.get('state') || 'planned', look:url.get('look') || 'use', cmp:url.get('cmp') || 'none', split:url.get('split') !== '0', topic:'', layers:{} };
let plans = [], model = null, parts = [], ghost = [], job = 0;
// צבע לכל סוג תוכנית: עוזר להתמצא, וחוזר בלשונית, בתוכנית הנבחרת ובקו שמעל הכותרת
const TOPIC = { site:{ color:'#9a6b2f', hint:'לפי שרטוטי האדריכל' }, renewal:{ color:BLUE_LINE, hint:'לפי הוראות התב"ע' }, taba:{ color:'#5b6b62', hint:'לפי הוראות התב"ע' } };
const STAGE = { approved:'מאושרת', planning:'בתכנון', deposited:'בהפקדה' };
const num = (v, d = 0) => v.toLocaleString('he-IL', { maximumFractionDigits:d, minimumFractionDigits:d });

// ── תצוגה תלת-ממדית ──
const view = $('view'), renderer = new T.WebGLRenderer({ antialias:true, alpha:true, preserveDrawingBuffer:true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio)); view.prepend(renderer.domElement);
const scene = new T.Scene(), cam = new T.PerspectiveCamera(35, 1, 1, 5000), ctl = new OrbitControls(cam, renderer.domElement);
scene.add(new T.HemisphereLight(0xffffff, 0xb8b4a8, 1.15));
const sun = new T.DirectionalLight(0xffffff, 1.6); sun.position.set(-160, 260, 120); scene.add(sun);
const group = new T.Group(), bed = new T.Group(); scene.add(group, bed);
ctl.minDistance = 30; ctl.maxDistance = 2500; ctl.enableDamping = false;
let home = () => {};
const draw = () => renderer.render(scene, cam);
ctl.addEventListener('change', draw);
applyOrbit(ctl, cam, renderer.domElement, T, { changed:draw, reset:() => home() });
const resize = () => { const w = view.clientWidth, h = view.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / Math.max(1, h); cam.updateProjectionMatrix(); draw(); };
new ResizeObserver(resize).observe(view);

const geo = p => { const n = p.numProp, pos = new Float32Array(p.positions.length / n * 3);
  for(let i = 0, j = 0; i < p.positions.length; i += n, j += 3){ pos[j] = p.positions[i]; pos[j + 1] = p.positions[i + 2]; pos[j + 2] = -p.positions[i + 1]; } // Z למעלה במודל, Y למעלה בתצוגה
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(new T.BufferAttribute(p.indices, 1));
  const flat = g.toNonIndexed(); flat.computeVertexNormals(); return flat; };
function show(){
  group.clear(); bed.clear();
  if(!model) return draw();
  const under = S.look === 'under', site = model.kind === 'site', cmp = site ? S.cmp : 'none', [sx, sy, sz0] = model.size;
  const dx = cmp === 'side' ? sx + 14 : 0;   // התב"ע מוצגת לצד תוכנית הבינוי, באותו קנה מידה
  for(const p of parts){
    if(site && S.look === 'plate' && p.group !== 'plate') continue;   // הלוח לבד: הבניינים נשלפו
    const flat = geo(p);
    const color = S.look === 'use' || S.look === 'plate' ? p.color : site && p.f ? FILAMENTS[p.f - 1].color : '#e9e6dd';
    const mat = new T.MeshStandardMaterial({ color, roughness:.82, metalness:0, flatShading:true });
    if(under){ // החריטה בתחתית: פני הכיס כהים, כדי שהתווית תיקרא
      const a = flat.getAttribute('position'), col = new Float32Array(a.count * 3);
      for(let i = 0; i < a.count; i += 3){ const deep = a.getY(i) > 0.05 && a.getY(i) < 0.6 && a.getY(i + 1) > 0.05 && a.getY(i + 1) < 0.6 && a.getY(i + 2) > 0.05 && a.getY(i + 2) < 0.6;
        for(let j = 0; j < 3; j++){ const c = deep ? 0.12 : 0.9; col[(i + j) * 3] = col[(i + j) * 3 + 1] = col[(i + j) * 3 + 2] = c; } }
      flat.setAttribute('color', new T.BufferAttribute(col, 3)); mat.vertexColors = true; mat.color.set('#ffffff');
    }
    const mesh = new T.Mesh(flat, mat); mesh.userData = { key:p.key, dx:0 }; group.add(mesh);
  }
  if(cmp !== 'none'){
    if(cmp === 'side' && model.frame){ // לוח ניטרלי מתחת לנפחי התב"ע, באותו מתאר
      const sh = new T.Shape(model.frame[0].map(q => new T.Vector2(q[0], q[1]))), base = new T.Mesh(new T.ExtrudeGeometry(sh, { depth:PLATE.top, bevelEnabled:false }), new T.MeshStandardMaterial({ color:'#f2f0ea', roughness:.9 }));
      base.rotation.x = -Math.PI / 2; base.position.x = dx; group.add(base);
    }
    for(const p of ghost){ const mesh = new T.Mesh(geo(p), new T.MeshStandardMaterial({ color:p.color, roughness:.8, flatShading:true, transparent:cmp === 'in', opacity:cmp === 'in' ? .32 : 1, depthWrite:cmp !== 'in' }));
      mesh.position.x = dx; mesh.userData = { key:p.key, dx, taba:true }; mesh.renderOrder = 2; group.add(mesh); }
  }
  group.rotation.x = under ? Math.PI : 0;
  const pr = PRINTERS.find(p => p.id === S.printer), sz = site && S.look === 'plate' && cmp === 'none' ? 8 : sz0;
  // המשטח: מלבן דק מתחת למודל, רק כשהמודל נכנס
  if(!under){
    const turn = !(sx <= pr.x - 10 && sy <= pr.y - 10) && (sx <= pr.y - 10 && sy <= pr.x - 10);
    const plate = new T.Mesh(new T.PlaneGeometry(turn ? pr.y : pr.x, turn ? pr.x : pr.y), new T.MeshBasicMaterial({ color:0xdedbd2, transparent:true, opacity:.55 }));
    plate.rotation.x = -Math.PI / 2; plate.position.y = -0.3; bed.add(plate);
    const edge = new T.LineSegments(new T.EdgesGeometry(plate.geometry), new T.LineBasicMaterial({ color:0x8f8c84 })); edge.rotation.x = -Math.PI / 2; edge.position.y = -0.25; bed.add(edge);
  }
  const d = (Math.max(sx + dx, sy) * 1.5 + sz * 1.5) * (sz0 !== sz ? 1.2 : 1);
  home = () => { cam.position.set(dx / 2 + (under ? 0 : -d * .55), under ? d * .95 : d * .5 + sz * .45, under ? -0.01 : d * .72); ctl.target.set(dx / 2, under ? 0 : sz * .42, 0); ctl.update(); draw(); };
  home();
}

// ── לחיצה על מבנה: כרטיס הזכויות שלו, לפי טבלה 5 ──
const RIGHTS = [['use', 'ייעוד'], ['lot_size', 'שטח המגרש', 'מ"ר'], ['units', 'יחידות דיור'], ['floors_above', 'קומות מעל הקרקע'], ['podium_floors', 'מהן קומות מסד'], ['floors_below', 'קומות מתחת לקרקע'], ['height_m', 'גובה מרבי', "מ'"], ['coverage_pct', 'תכסית', '%'],
  ['main_above', 'שטח עיקרי מעל הקרקע', 'מ"ר'], ['service_above', 'שטח שירות מעל הקרקע', 'מ"ר'], ['main_below', 'שטח עיקרי מתחת לקרקע', 'מ"ר'], ['service_below', 'שטח שירות מתחת לקרקע', 'מ"ר'], ['total_area', 'סך כל השטח', 'מ"ר'],
  ['commercial_main', 'מסחר, עיקרי', 'מ"ר'], ['commercial_service_above', 'מסחר, שירות', 'מ"ר'], ['public_in_lot_main', 'שימוש ציבורי במגרש, עיקרי', 'מ"ר'], ['public_in_lot_service_above', 'שימוש ציבורי במגרש, שירות', 'מ"ר'], ['balconies_m2', 'מרפסות', 'מ"ר'], ['max_floor_m2', 'קומה טיפוסית, עד', 'מ"ר']];
const inside = (r, x, y) => { let c = false; for(let i = 0, j = r.length - 1; i < r.length; j = i++){ const a = r[i], b = r[j]; if((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
const esc = t => String(t).replace(/[&<>]/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;' }[c]));
function card(pick){
  const box = $('card'); if(!pick){ box.hidden = true; return; }
  const lots = pick.lots.filter(l => l != null), rows = model.rights ? lots.map(l => model.rights.lots.find(r => String(r.lot) === String(l))).filter(Boolean) : [];
  let h = `<button class="x" aria-label="סגירה">×</button><h3>${esc(pick.name || 'נפח בתב"ע')}${lots.length ? ` · תא שטח ${lots.join(', ')}` : ''}</h3>`;
  if(pick.label) h += `<p class="as-built"><b>בתוכנית הבינוי:</b> ${esc(pick.label.split(', ').map(t => t.replace(/^.*· /, '')).join(', ועוד '))}</p>`;
  if(!rows.length) h += `<p>אין כאן טבלת זכויות ${lots.length ? 'לתא השטח הזה' : 'לתוכנית הזאת'}. הנתון לא הומצא.</p>`;
  for(const r of rows){
    h += `<p class="src">הזכויות לפי טבלה 5 בתב"ע ${esc(model.tabaNumber)}</p><table>` + RIGHTS.filter(f => r[f[0]] != null && r[f[0]] !== '').map(f => `<tr><td>${f[1]}</td><td>${typeof r[f[0]] === 'number' ? num(r[f[0]], r[f[0]] % 1 ? 1 : 0) : esc(r[f[0]])}${f[2] ? ' ' + f[2] : ''}</td></tr>`).join('') + '</table>';
    if(r.notes) h += `<p class="note">${esc(r.notes)}</p>`; if(r.ref) h += `<p class="src">המקור: ${esc(r.ref)}</p>`;
  }
  box.innerHTML = h; box.hidden = false; box.querySelector('.x').onclick = () => card(null);
}
{ const ray = new T.Raycaster(); let down = null;
  renderer.domElement.addEventListener('pointerdown', e => { down = [e.clientX, e.clientY]; });
  renderer.domElement.addEventListener('pointerup', e => {
    if(!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5 || !model || !model.picks || S.look === 'under') return;
    const r = renderer.domElement.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, -(e.clientY - r.top) / r.height * 2 + 1), cam);
    const hit = ray.intersectObjects(group.children, false)[0]; if(!hit || !hit.object.userData.key) return card(null);
    const u = hit.object.userData, x = hit.point.x - u.dx, y = -hit.point.z;
    let pick = model.picks.find(q => q.key === u.key && !q.taba && u.key.startsWith('bld:'));
    if(!pick){ const here = model.picks.filter(q => !!q.taba === !!u.taba && !q.key.startsWith('bld:') && q.rings.some(g => inside(g, x, y))); pick = here.find(q => q.key === u.key) || (u.key.startsWith('use:') || u.key.startsWith('lot:') || u.taba ? here.find(q => q.key.startsWith('use:')) || here[0] : null); }
    card(pick || null);
  });
}

// ── לוחות ──
function listPlans(){
  const q = $('search').value.trim(), box = $('planList'); box.textContent = '';
  const groups = [...new Map(plans.map(p => [p.group, p.groupLabel])).entries()], tb = $('topics'); tb.textContent = '';
  for(const [g, label] of groups){ const b = document.createElement('button'); b.className = 'topic' + (g === S.topic && !q ? ' on' : ''); b.setAttribute('role', 'tab'); b.style.setProperty('--topic', (TOPIC[g] || TOPIC.taba).color);
    b.innerHTML = `<b>${label}</b><small>${plans.filter(p => p.group === g).length} · ${(TOPIC[g] || TOPIC.taba).hint}</small>`; b.onclick = () => { S.topic = g; $('search').value = ''; listPlans(); }; tb.append(b); }
  let grp = '';
  for(const p of plans){
    if(q ? !(p.title.includes(q) || p.number.includes(q) || (p.taba || '').includes(q)) : p.group !== S.topic) continue;
    if(q && p.groupLabel !== grp){ grp = p.groupLabel; const h = document.createElement('div'); h.className = 'group'; h.textContent = grp; box.append(h); }
    const b = document.createElement('button'); b.className = 'plan' + (p.slug === S.slug ? ' on' : ''); b.setAttribute('role', 'option'); b.style.setProperty('--topic', (TOPIC[p.group] || TOPIC.taba).color);
    const t = document.createElement('b'); t.textContent = p.title.replace(/^מתחם /, '');
    const c = document.createElement('span'); c.className = 'chip'; c.textContent = p.kind === 'site' ? p.buildings + ' בניינים' : p.volumes ? p.volumes + ' נפחים' : 'בלי נפחים';
    const s = document.createElement('small'); s.textContent = p.kind === 'site' ? `${p.number} · בתב"ע ${p.taba}` : p.number + (p.related.length ? ` · ${p.related.length} תוכניות בינוי` : '');
    b.append(t, c, s); b.onclick = () => { S.slug = p.slug; S.scale = 'auto'; S.layers = {}; run(); }; box.append(b);
  }
}
function controls(){
  $('printer').innerHTML = PRINTERS.map(p => `<option value="${p.id}">${p.label}</option>`).join(''); $('printer').value = S.printer;
  const auto = model ? ` (1:${num(model.autoScale)})` : '';
  $('scale').innerHTML = `<option value="auto">אוטומטי: הגדול שנכנס${auto}</option>` + SCALES.map(s => `<option value="${s}">1:${num(s)}</option>`).join(''); $('scale').value = S.scale;
  const site = (plans.find(x => x.slug === S.slug) || {}).kind === 'site';
  const cur = plans.find(x => x.slug === S.slug); if(cur){ document.body.style.setProperty('--topic', (TOPIC[cur.group] || TOPIC.taba).color); }
  document.body.classList.toggle('is-site', site);
  document.querySelectorAll('[data-cmp]').forEach(b => b.classList.toggle('on', b.dataset.cmp === S.cmp));
  document.querySelectorAll('[data-split]').forEach(b => b.classList.toggle('on', (b.dataset.split === '1') === S.split));
  if(plans.length){ if(site && S.look === 'under') S.look = 'use'; if(!site && S.look === 'plate') S.look = 'use'; }
  document.querySelectorAll('[data-state]').forEach(b => b.classList.toggle('on', b.dataset.state === S.state));
  document.querySelectorAll('[data-look]').forEach(b => b.classList.toggle('on', b.dataset.look === S.look));
}
function panel(){
  const p = plans.find(x => x.slug === S.slug);
  if(!p || !model){ $('facts').innerHTML = ''; return; }
  if((model.kind === 'site') !== (p.kind === 'site')) return;
  $('title').textContent = `${p.title}, בקנה מידה 1:${num(model.scale)}`;
  $('subtitle').textContent = `${p.number} · ${STAGE[p.stage] || 'סטטוס לבדיקה'}${p.units ? ' · ' + num(p.units) + ' דירות' : ''} · ${num(model.realSize[0])} על ${num(model.realSize[1])} מ' במציאות`;
  document.title = `${p.title} להדפסה · מדפיסים תוכנית`;
  const [x, y, z] = model.size, st = model.stats, h = Math.floor(st.hours), m = Math.round((st.hours - h) * 60);
  related(p); docs(p);
  if(model.kind === 'site') return sitePanel(p, x, y, z, st, h, m);
  const fit = model.split ? '<b class="ok">נכנס למשטח: לוח וחלקים נשלפים</b>' : model.fits ? '<b class="ok">נכנס למשטח, בחתיכה אחת</b>' : `<b class="bad">גדול מהמשטח: ${model.tiles.nx * model.tiles.ny} אריחים</b>`;
  $('facts').innerHTML = `
    <div class="fact wide">${fit}<span>${num(x)} × ${num(y)} × ${num(z)} מ"מ${model.angle ? `, מסובב ${model.angle}° כדי להיכנס` : ''}</span></div>
    <div class="fact"><b>${h ? h + ' ש\' ' : ''}${m} ד'</b><span>זמן הדפסה, הערכה</span></div>
    <div class="fact"><b>${num(st.grams)} גרם</b><span>חומר, הערכה (${num(st.meters, 1)} מ' חוט)</span></div>
    <div class="fact"><b class="${st.watertight ? 'ok' : 'bad'}">${st.watertight ? 'אטום' : 'לא אטום'}</b><span>${model.split ? `לוח אחד ו-${num(st.pieces)} חלקים נשלפים` : `גוף אחד, ${num(st.tris)} משולשים`}</span></div>
    <div class="fact"><b>${num(1000 / model.scale * 10, 1)} מ"מ</b><span>שווים 10 מ' במציאות</span></div>`;
  $('details').innerHTML = DETAILS.map(d => `<li class="${model.used.includes(d.id) ? '' : 'off'}"><span>${d.label}<small>${model.used.includes(d.id) ? d.source : d.when}</small></span></li>`).join('');
  $('notes').innerHTML = [model.split ? 'כל ייעוד מודפס בנפרד, בחוט שלו: בלי החלפות חוט בגובה. בלוח, הצבעים רק בשכבות העליונות.' : '', ...model.notes, p.missing ? 'חסר במודל: ' + p.missing : ''].filter(Boolean).map(n => `<p>${n}</p>`).join('');
  $('sources').innerHTML = `<span>הנפחים: ${p.src || 'מודל התוכנית ב"מה נבנה סביבי" (נפחי התב"ע, חלקם הערכה).'}</span>` +
    (model.context ? `<span>הקרקע והקיים: ${model.context.source}, ${model.context.fetched}. ${model.context.license}.</span>` : '') + '<span>רוחב הכבישים לפי סוג הכביש, הערכה.</span>';
  $('legend').innerHTML = S.look === 'use' ? parts.filter(q => !(q.key.startsWith('lot:') || q.key.startsWith('fix:')) || !parts.some(z => z.key === 'use:' + q.key.slice(4))).map(q => `<span><i style="background:${q.color}"></i>${q.name}${q.key.startsWith('use:') && ROOF[q.key.slice(4)] && ROOF[q.key.slice(4)].kind !== 'flat' && model.used.includes('roofs') ? ' · ' + ROOF[q.key.slice(4)].label : ''}</span>`).join('') + (parts.some(q => q.key.startsWith('lot:')) ? '<span class="wide">הקרקע של כל מגרש: גוון בהיר של צבע הייעוד שלו.</span>' : '')
    : S.look === 'under' ? '<span>התחתית: מספר התוכנית, קנה המידה, סרגל וחץ צפון, חרוטים במראה</span>' : '<span>חוט בצבע אחד: הייעוד נקרא מחתימת הגג, והקרקע מהמפלסים</span>';
  const pr = PRINTERS.find(q => q.id === S.printer); $('bed').textContent = S.look === 'under' ? '' : `המשטח האפור: ${pr.x} × ${pr.y} מ"מ`;
  $('dlStl').disabled = $('dl3mf').disabled = false; $('dl3mf').textContent = model.split ? 'קובץ הדפסה בצבעי הייעוד: לוח וחלקים' : 'קובץ הדפסה בצבעי הייעוד'; fixed(); $('legend').classList.remove('dense'); $('layersBox').hidden = true;
  $('dlStl').textContent = model.split ? 'קובצי הדפסה בצבע אחד' : model.fits ? 'קובץ הדפסה בצבע אחד' : `${model.tiles.nx * model.tiles.ny} אריחים בצבע אחד`;
  $('fileHelp').innerHTML = FILE_HELP; $('bed').textContent += S.look === 'under' ? '' : ' · לחיצה על נפח: הזכויות שלו';
}
// הקשר בין תב"ע לתוכניות הבינוי שבתוכה: רואים מה יש, ועוברים בלחיצה
const LEVEL = { drawing:'שרטוט אדריכל', bim:'מודל BIM', concept:'תכנון רעיוני', taba:'נפח תב"ע בלבד', none:'בלי מודל' };
function related(p){
  const box = $('related'); box.textContent = '';
  const go = (label, slug, title) => { const b = document.createElement(slug ? 'button' : 'span'); b.className = slug ? 'rel on' : 'rel'; b.textContent = label; if(title) b.title = title; if(slug) b.onclick = () => { S.slug = slug; S.scale = 'auto'; run(); }; box.append(b); };
  if(p.kind === 'site'){ const t = plans.find(q => q.kind !== 'site' && q.number === p.taba); const n = document.createElement('span'); n.className = 'rel-name'; n.textContent = 'נגזרת מהתב"ע'; box.append(n); go(p.taba + (t ? ': למודל ההוראות' : ''), t ? t.slug : null); return; }
  if(!p.related.length) return;
  const n = document.createElement('span'); n.className = 'rel-name'; n.textContent = 'תוכניות בינוי בתב"ע'; box.append(n);
  for(const r of p.related) go(`${r.number}${r.place ? ' · ' + r.place.replace(/^.*?, /, '') : ''}`, r.slug, LEVEL[r.level] + (r.slug ? ': למודל ההדפסה' : ''));
}
// מסמכי המקור של התוכנית: הוראות ותשריט של התב"ע, ותוכנית האדריכל של תוכנית הבינוי. כל מסמך נפתח בחלון נפרד.
let DOCS = null; const docsReady = fetch('data/docs/index.json').then(r => r.ok ? r.json() : null).catch(() => null).then(d => { DOCS = d || { taba:{}, site:{} }; });
function openDoc(e){ const a = e.currentTarget, w = Math.min(1200, screen.availWidth - 80), h = Math.min(900, screen.availHeight - 80);
  const win = window.open(a.href, 'doc' + a.dataset.i, `popup=yes,width=${w},height=${h},left=${Math.round((screen.availWidth - w) / 2)},top=${Math.round((screen.availHeight - h) / 2)},resizable=yes,scrollbars=yes`);
  if(win){ e.preventDefault(); win.focus(); } }   // אם הדפדפן חסם את החלון, הקישור נפתח בלשונית חדשה
async function docs(p){
  const box = $('docs'); box.textContent = ''; await docsReady; if(plans.find(q => q.slug === S.slug) !== p) return;
  const groups = [], tabaOf = num => plans.find(q => q.kind !== 'site' && q.number === num);
  if(p.kind === 'site'){ groups.push(['site', 'תוכנית האדריכל', DOCS.site[p.slug]]); const t = tabaOf(p.taba); groups.push(['taba', `התב"ע ${p.taba}`, t && DOCS.taba[t.slug]]); }
  else { groups.push(['taba', 'התב"ע', DOCS.taba[p.slug]]); for(const r of p.related) if(r.slug) groups.push(['site', `תוכנית הבינוי ${r.number}`, DOCS.site[r.slug]]); }
  let i = 0;
  for(const [kind, name, list] of groups){ if(!list || !list.length) continue;
    const n = document.createElement('span'); n.className = 'rel-name'; n.textContent = (i ? '' : 'מסמכי מקור · ') + name; box.append(n);
    for(const d of list){ const a = document.createElement('a'); a.className = 'doc ' + kind; a.href = d.url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = d.title; a.title = (d.note ? d.note + ' ' : '') + 'נפתח בחלון נפרד'; a.dataset.i = i++; a.onclick = openDoc; box.append(a); } }
  if(!i && p.kind){ const n = document.createElement('span'); n.className = 'rel-name'; n.textContent = 'מסמכי מקור: עוד לא צורפו לתוכנית הזו'; box.append(n); }
}
function sitePanel(p, x, y, z, st, h, m){
  $('title').textContent = `${p.title}: תוכנית הבינוי, בקנה מידה 1:${num(model.scale)}`;
  $('subtitle').textContent = `${p.number} · בתב"ע ${p.taba} · ${p.stage} · ${num(model.realSize[0])} על ${num(model.realSize[1])} מ' במציאות`;
  document.title = `${p.title}, תוכנית בינוי להדפסה · מדפיסים תוכנית`;
  const fit = model.fits ? '<b class="ok">נכנס למשטח, בלוח אחד</b>' : '<b class="bad">גדול מהמשטח בקנה המידה הזה</b>';
  $('facts').innerHTML = `
    <div class="fact wide">${fit}<span>${num(x)} × ${num(y)} × ${num(z)} מ"מ${model.angle ? `, מסובב ${model.angle}° כדי להיכנס` : ''}</span></div>
    <div class="fact"><b>${h ? h + " ש' " : ''}${m} ד'</b><span>זמן הדפסה, הערכה</span></div>
    <div class="fact"><b>${num(st.grams + st.purgeGrams)} גרם</b><span>הלוח ${num(st.plateGrams)}, הבניינים ${num(st.grams - st.plateGrams)}, ניקוי ${num(st.purgeGrams)} (הערכה)</span></div>
    <div class="fact"><b class="${st.watertight && st.bodies === 1 ? 'ok' : 'bad'}">${st.watertight ? 'אטום' : 'לא אטום'}</b><span>לוח אחד ו-${st.pieces - 1} בניינים נשלפים</span></div>
    <div class="fact"><b>${num(model.swaps)} החלפות חוט</b><span>בלוח בלבד, הערכה. הבניינים בחוט אחד</span></div>`;
  $('details').innerHTML = SITE_DETAILS.map(d => `<li class="${model.used.includes(d.id) ? '' : 'off'}"><span>${d.label}<small>${model.used.includes(d.id) ? d.source : d.when}</small></span></li>`).join('');
  const c = model.counts;
  $('notes').innerHTML = [`${num(c.trees)} עצים, ${num(c.marks)} סימונים, ${num(c.opens)} פתחים בחזיתות.`, ...model.notes, model.ghostOut && S.cmp !== 'none' ? `${model.ghostOut} נפחים של התב"ע נמצאים מחוץ לתחום תוכנית הבינוי, ולא מוצגים.` : ''].filter(Boolean).map(n => `<p>${n}</p>`).join('') +
    '<h3>ארבעת החוטים</h3>' + model.filaments.map(f => `<p class="fil"><i style="background:${FILAMENTS[f.f - 1].color}"></i><b>${FILAMENTS[f.f - 1].name}:</b> ${[...new Set(f.parts.map(n => n.replace(/ \(בקומת הקרקע\)$/, '').replace(/^בניין .*$/, 'בניינים')))].join(', ')}</p>`).join('');
  $('sources').innerHTML = `<span>המודל: ${p.src}.</span><span>הנתונים מאפליקציית תוכניות הבינוי (PLANS-GH), תיק ${p.slug.replace('tb-', '')}.</span><span>גובה הקומות והפתחים: הנחות של המודל, מסומנות שם.</span>`;
  // המקרא הוא רשימת השכבות שבצד. על המודל נשאר רק מה שאין לו מקום אחר.
  $('legend').classList.add('dense');
  $('legend').innerHTML = S.cmp !== 'none' ? ghost.map(g => `<span><i style="background:${g.color}"></i>${g.name}</span>`).join('') + `<span class="wide">${S.cmp === 'side' ? 'משמאל תוכנית הבינוי, מימין נפחי התב"ע' : 'השקוף: המעטפת שהתב"ע מתירה'}. נפחי התב"ע לצפייה בלבד, ולא נכנסים לקובץ.</span>`
    : S.look === 'print' ? FILAMENTS.map(f => `<span><i style="background:${f.color}"></i>חוט ${f.id}: ${f.use}</span>`).join('') : '';
  const pr = PRINTERS.find(q => q.id === S.printer); $('bed').textContent = `המשטח האפור: ${pr.x} × ${pr.y} מ"מ · לחיצה על מבנה: הזכויות שלו`;
  $('dlStl').disabled = $('dl3mf').disabled = !model.fits;
  $('dl3mf').textContent = 'קובץ הדפסה בצבעים: לוח ובניינים'; $('dlStl').textContent = 'קובצי הדפסה בצבע אחד'; $('fileHelp').innerHTML = FILE_HELP;
  // השכבות: כל אזור הוא חלק נפרד בקובץ, עם שם. מה שמכבים כאן חוזר לריצוף, ולא מודפס.
  const KIND = { zone:'אזורי הפיתוח', mark:'סימונים', tree:'עצים', use:'קומת הקרקע, בתחתית השקע' }; let lh = '';
  for(const kind of ['zone', 'mark', 'tree', 'use']){ const ls = model.layers.filter(l => l.kind === kind); if(!ls.length) continue;
    lh += `<h4>${KIND[kind]}</h4>` + ls.map(l => `<label class="layer${l.on ? '' : ' off'}"><input type="checkbox" data-layer="${l.key}" ${l.on ? 'checked' : ''}><i style="background:${l.color}"></i><span>${l.name}</span><small>${l.small ? 'קטן מכדי להיקרא' : l.area ? num(l.area) + ' מ"ר' : l.count ? num(l.count) : ''} · חוט ${l.f}</small></label>`).join(''); }
  $('layers').innerHTML = lh; $('layersBox').hidden = false;
  $('layers').querySelectorAll('input').forEach(i => i.onchange = () => { S.layers[i.dataset.layer] = i.checked; run(); });
  $('leftOut').innerHTML = SITE_LEFT_OUT.map(n => `<li><b>${n.what}:</b> ${n.why}</li>`).join('');
  $('notPrinted').innerHTML = SITE_NOT_PRINTED.map(n => `<li><b>${n.what}:</b> ${n.why}</li>`).join('');
  $('slicer').innerHTML = `<span>שכבה ${SLICER.layer} מ"מ, ${SLICER.walls} דפנות, מילוי ${SLICER.infill}% (${SLICER.pattern}). בלי תמיכות.</span><span>הדפסה ראשונה: לוח הפיתוח, בארבעה חוטים. מעל ${num(PLATE.top + PLATE.rise, 1)} מ"מ מודפס רק הירוק.</span><span>הדפסה שנייה: הבניינים, בחוט אחד. הם מונחים בקובץ ליד הלוח.</span><span>מרווח השקע: ${PLATE.clear} מ"מ מכל צד. אם הבניין הדוק, משייפים קלות את הבסיס.</span>`;
}
const FILE_HELP = '<b>בצבעים (3MF):</b> קובץ אחד שזוכר את החלקים ואת הצבע של כל אחד. פותחים אותו בתוכנת המדפסת, Bambu Studio. <b>בצבע אחד (STL):</b> הצורה בלבד, בלי צבע. מתאים לכל מדפסת.';
const GLOSSARY = [['3MF', 'סוג קובץ להדפסה בתלת-ממד. שומר צורה, חלקים וצבעים בקובץ אחד.'], ['STL', 'סוג קובץ ותיק להדפסה בתלת-ממד. שומר צורה בלבד.'], ['אטום', 'גוף סגור מכל צדדיו, בלי חורים. רק גוף כזה המדפסת יודעת להדפיס.'], ['חוט', 'חומר ההדפסה, בגליל. כל צבע הוא חוט נפרד, וה-AMS מחזיק ארבעה.'], ['החלפת חוט', 'מעבר מצבע לצבע באמצע ההדפסה. כל מעבר עולה כדקה וקצת חומר.'], ['שקע', 'שקערורית בלוח בצורת הבניין. הבניין יושב בה, ואפשר לשלוף אותו.'], ['תא שטח', 'מגרש בתב"ע. לכל תא שטח שורה בטבלה 5, עם הזכויות שלו.'], ['טבלה 5', 'טבלת הזכויות בהוראות התב"ע: שטחים, קומות, גובה ויחידות דיור.'], ['תוכנת המדפסת', 'התוכנה שמכינה את הקובץ להדפסה (חותך). ל-Bambu: Bambu Studio.']];
function fixed(){
  $('glossary').innerHTML = GLOSSARY.map(g => `<dt>${g[0]}</dt><dd>${g[1]}</dd>`).join('');
  $('notPrinted').innerHTML = NOT_PRINTED.map(n => `<li><b>${n.what}:</b> ${n.why}</li>`).join('');
  $('slicer').innerHTML = `<span>שכבה ${SLICER.layer} מ"מ, ${SLICER.walls} דפנות, מילוי ${SLICER.infill}% (${SLICER.pattern}).</span><span>${SLICER.top} שכבות עליונות, ${SLICER.bottom} תחתונות.</span><span>${SLICER.note}</span><span>הקובץ מלא: החותך מרוקן אותו. כך נחסך חומר בלי לסכן את האטימות.</span>`;
  $('standardBody').innerHTML = `
    <p>גרסה ${VERSION}. כלל אחד: <b>הגודל המודפס קובע מה מופיע</b>, ולא הרצון להראות הכול. פרט קטן מ-${LIMITS.minFeature} מ"מ לא מודפס.</p>
    <h3>סולם קני המידה</h3><p>${SCALES.map(s => '1:' + num(s)).join(' · ')}</p>
    <p>תוכנית מקבלת את השלב הגדול ביותר שבו היא נכנסת למשטח ולגובה המדפסת. שתי תוכניות באותו שלב ניתנות להשוואה זו ליד זו.</p>
    <h3>מה מופיע, ומתי</h3><table><tr><th>פרט</th><th>מתי</th><th>מקור</th></tr>${DETAILS.map(d => `<tr><td>${d.label}</td><td>${d.when}</td><td>${d.source}</td></tr>`).join('')}</table>
    <h3>מפלסי הקרקע, מ"מ</h3><table><tr><th>מים</th><th>כביש</th><th>מדרכה וקרקע</th><th>מגרש</th><th>הקו הכחול</th></tr><tr><td>${GROUND.water}</td><td>${GROUND.road}</td><td>${GROUND.land}</td><td>${GROUND.lot}</td><td>${GROUND.ridge}</td></tr></table>
    <h3>חתימת הגג לפי ייעוד</h3><table><tr><th>ייעוד</th><th>גג</th></tr>${Object.entries(ROOF).filter(([k]) => k !== 'unknown' && k !== 'open').map(([k, v]) => `<tr><td>${landUseLabel(k)}</td><td>${v.label}</td></tr>`).join('')}</table>
    <h3>מה לא מודפס, ולמה</h3><table>${NOT_PRINTED.map(n => `<tr><td>${n.what}</td><td>${n.why}</td></tr>`).join('')}</table>`;
}
async function run(){
  const my = ++job; { const cur = plans.find(p => p.slug === S.slug); if(cur) S.topic = cur.group; } listPlans(); controls();
  const q = new URLSearchParams(); q.set('plan', S.slug); if(S.printer !== DEFAULT_PRINTER) q.set('printer', S.printer); if(S.scale !== 'auto') q.set('scale', S.scale);
  if(S.state !== 'planned') q.set('state', S.state); if(S.look !== 'use') q.set('look', S.look); if(S.cmp !== 'none') q.set('cmp', S.cmp); if(!S.split) q.set('split', '0');
  history.replaceState(null, '', '?' + q);
  $('busy').hidden = false; $('dlStl').disabled = $('dl3mf').disabled = true;
  try{
    const r = await ask('build', { slug:S.slug, printer:S.printer, scale:S.scale, state:S.state, layers:S.layers, split:S.split });
    if(my !== job) return;
    model = r.model; parts = r.parts; ghost = r.ghost || []; card(null); controls(); panel(); show();
    document.body.dataset.ready = S.slug + ':' + model.scale + ':' + S.state + ':' + S.look;
  }catch(e){ if(my === job){ $('notes').innerHTML = `<p>הבנייה נכשלה: ${e.message}</p>`; } }
  finally{ if(my === job) $('busy').hidden = true; }
}
async function download(format){
  const b = format === '3mf' ? $('dl3mf') : $('dlStl'), t = b.textContent; b.disabled = true; b.textContent = 'מכין קובץ';
  try{ const r = await ask('file', { format }), a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([r.bytes], { type:'application/octet-stream' })); a.download = r.name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }finally{ b.disabled = false; b.textContent = t; }
}

$('search').oninput = listPlans;
$('printer').onchange = e => { S.printer = e.target.value; run(); };
$('scale').onchange = e => { S.scale = e.target.value; run(); };
document.querySelectorAll('[data-state]').forEach(b => b.onclick = () => { S.state = b.dataset.state; run(); });
const redraw = () => { card(null); controls(); panel(); show(); const q = new URLSearchParams(location.search); S.cmp !== 'none' ? q.set('cmp', S.cmp) : q.delete('cmp'); S.look !== 'use' ? q.set('look', S.look) : q.delete('look'); history.replaceState(null, '', '?' + q); document.body.dataset.ready = S.slug + ':' + model.scale + ':' + S.state + ':' + S.look; };
document.querySelectorAll('[data-split]').forEach(b => b.onclick = () => { S.split = b.dataset.split === '1'; run(); });
document.querySelectorAll('[data-cmp]').forEach(b => b.onclick = () => { S.cmp = b.dataset.cmp; if(S.cmp !== 'none' && S.look === 'plate') S.look = 'use'; redraw(); });
document.querySelectorAll('[data-look]').forEach(b => b.onclick = () => { S.look = b.dataset.look; controls(); panel(); show(); document.body.dataset.ready = S.slug + ':' + model.scale + ':' + S.state + ':' + S.look; });
$('dlStl').onclick = () => download('stl'); $('dl3mf').onclick = () => download('3mf');
$('navStandard').onclick = e => { e.preventDefault(); $('standard').showModal(); };
fixed(); controls(); resize();
plans = (await ask('init')).plans;
{ const byNumber = plans.find(p => p.number === S.slug); if(byNumber) S.slug = byNumber.slug; }   // קישור מאפליקציה אחרת מגיע עם מספר התוכנית
if(!plans.some(p => p.slug === S.slug)) S.slug = '112-101-02-3';   // הדוגמה: המרינה
run();
