// המסך: בחירת תוכנית, מדפסת וקנה מידה, תצוגה מקדימה, והורדה.
import * as T from './vendor/three.module.min.js';
import { OrbitControls } from './vendor/OrbitControls.js';
import { applyOrbit, BLUE_LINE } from './standard/urban-standard.mjs';
import { PRINTERS, DEFAULT_PRINTER, SCALES, DETAILS, NOT_PRINTED, SLICER, ROOF, GROUND, LIMITS, VERSION } from './lib/print-standard.mjs';
import { landUseLabel } from './standard/urban-standard.mjs';
import { SITE_DETAILS, SITE_NOT_PRINTED, FILAMENTS, PLATE } from './lib/site-standard.mjs';

const $ = id => document.getElementById(id);
const worker = new Worker('./worker.js', { type:'module' });
let seq = 0; const waiting = new Map();
worker.onmessage = e => { const w = waiting.get(e.data.id); if(w){ waiting.delete(e.data.id); e.data.error ? w.no(new Error(e.data.error)) : w.ok(e.data); } };
const ask = (type, o) => new Promise((ok, no) => { const id = ++seq; waiting.set(id, { ok, no }); worker.postMessage({ id, type, o }); });

const url = new URLSearchParams(location.search);
const S = { slug:url.get('plan') || '', printer:url.get('printer') || DEFAULT_PRINTER, scale:url.get('scale') || 'auto', state:url.get('state') || 'planned', look:url.get('look') || 'use' };
let plans = [], model = null, parts = [], job = 0;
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

function show(){
  group.clear(); bed.clear();
  if(!model) return draw();
  const under = S.look === 'under';
  for(const p of parts){
    const n = p.numProp, pos = new Float32Array(p.positions.length / n * 3);
    for(let i = 0, j = 0; i < p.positions.length; i += n, j += 3){ pos[j] = p.positions[i]; pos[j + 1] = p.positions[i + 2]; pos[j + 2] = -p.positions[i + 1]; } // Z למעלה במודל, Y למעלה בתצוגה
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.setIndex(new T.BufferAttribute(p.indices, 1));
    const flat = g.toNonIndexed(); flat.computeVertexNormals();
    const color = S.look === 'use' || S.look === 'plate' ? p.color : model.kind === 'site' && p.f ? FILAMENTS[p.f - 1].color : '#e9e6dd';
    if(model.kind === 'site' && S.look === 'plate' && p.group !== 'plate') continue;   // הלוח לבד: הבניינים נשלפו
    const mat = new T.MeshStandardMaterial({ color, roughness:.78, metalness:0, flatShading:true });
    if(under){ // החריטה בתחתית: פני הכיס כהים, כדי שהתווית תיקרא
      const a = flat.getAttribute('position'), col = new Float32Array(a.count * 3);
      for(let i = 0; i < a.count; i += 3){ const deep = a.getY(i) > 0.05 && a.getY(i) < 0.6 && a.getY(i + 1) > 0.05 && a.getY(i + 1) < 0.6 && a.getY(i + 2) > 0.05 && a.getY(i + 2) < 0.6;
        for(let j = 0; j < 3; j++){ const c = deep ? 0.12 : 0.9; col[(i + j) * 3] = col[(i + j) * 3 + 1] = col[(i + j) * 3 + 2] = c; } }
      flat.setAttribute('color', new T.BufferAttribute(col, 3)); mat.vertexColors = true; mat.color.set('#ffffff');
    }
    group.add(new T.Mesh(flat, mat));
  }
  group.rotation.x = under ? Math.PI : 0;
  const pr = PRINTERS.find(p => p.id === S.printer), [sx, sy, sz0] = model.size, sz = model.kind === 'site' && S.look === 'plate' ? 8 : sz0;
  // המשטח: מלבן דק מתחת למודל, רק כשהמודל נכנס
  if(!under){
    const turn = !(sx <= pr.x - 10 && sy <= pr.y - 10) && (sx <= pr.y - 10 && sy <= pr.x - 10);
    const plate = new T.Mesh(new T.PlaneGeometry(turn ? pr.y : pr.x, turn ? pr.x : pr.y), new T.MeshBasicMaterial({ color:0xdedbd2, transparent:true, opacity:.55 }));
    plate.rotation.x = -Math.PI / 2; plate.position.y = -0.3; bed.add(plate);
    const edge = new T.LineSegments(new T.EdgesGeometry(plate.geometry), new T.LineBasicMaterial({ color:0x8f8c84 })); edge.rotation.x = -Math.PI / 2; edge.position.y = -0.25; bed.add(edge);
  }
  const d = (Math.max(sx, sy) * 1.5 + sz * 1.5) * (sz0 !== sz ? 1.2 : 1);
  home = () => { cam.position.set(under ? 0 : -d * .55, under ? d * .95 : d * .5 + sz * .45, under ? -0.01 : d * .72); ctl.target.set(0, under ? 0 : sz * .42, 0); ctl.update(); draw(); };
  home();
}

// ── לוחות ──
function listPlans(){
  const q = $('search').value.trim(), box = $('planList'); box.textContent = '';
  let grp = '';
  for(const p of plans){
    if(q && !(p.title.includes(q) || p.number.includes(q) || (p.taba || '').includes(q))) continue;
    if(p.groupLabel !== grp){ grp = p.groupLabel; const h = document.createElement('div'); h.className = 'group'; h.textContent = grp; box.append(h); }
    const b = document.createElement('button'); b.className = 'plan' + (p.slug === S.slug ? ' on' : ''); b.setAttribute('role', 'option');
    const t = document.createElement('b'); t.textContent = p.title.replace(/^מתחם /, '');
    const c = document.createElement('span'); c.className = 'chip'; c.textContent = p.kind === 'site' ? p.buildings + ' בניינים' : p.volumes ? p.volumes + ' נפחים' : 'בלי נפחים';
    const s = document.createElement('small'); s.textContent = p.kind === 'site' ? `${p.number} · בתב"ע ${p.taba}` : p.number + (p.related.length ? ` · ${p.related.length} תוכניות בינוי` : '');
    b.append(t, c, s); b.onclick = () => { S.slug = p.slug; S.scale = 'auto'; run(); }; box.append(b);
  }
}
function controls(){
  $('printer').innerHTML = PRINTERS.map(p => `<option value="${p.id}">${p.label}</option>`).join(''); $('printer').value = S.printer;
  const auto = model ? ` (1:${num(model.autoScale)})` : '';
  $('scale').innerHTML = `<option value="auto">אוטומטי: הגדול שנכנס${auto}</option>` + SCALES.map(s => `<option value="${s}">1:${num(s)}</option>`).join(''); $('scale').value = S.scale;
  const site = (plans.find(x => x.slug === S.slug) || {}).kind === 'site';
  document.body.classList.toggle('is-site', site);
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
  related(p);
  if(model.kind === 'site') return sitePanel(p, x, y, z, st, h, m);
  const fit = model.fits ? '<b class="ok">נכנס למשטח, בחתיכה אחת</b>' : `<b class="bad">גדול מהמשטח: ${model.tiles.nx * model.tiles.ny} אריחים</b>`;
  $('facts').innerHTML = `
    <div class="fact wide">${fit}<span>${num(x)} × ${num(y)} × ${num(z)} מ"מ${model.angle ? `, מסובב ${model.angle}° כדי להיכנס` : ''}</span></div>
    <div class="fact"><b>${h ? h + ' ש\' ' : ''}${m} ד'</b><span>זמן הדפסה, הערכה</span></div>
    <div class="fact"><b>${num(st.grams)} גרם</b><span>חומר, הערכה (${num(st.meters, 1)} מ' חוט)</span></div>
    <div class="fact"><b class="${st.watertight ? 'ok' : 'bad'}">${st.watertight ? 'אטום' : 'לא אטום'}</b><span>גוף אחד, ${num(st.tris)} משולשים</span></div>
    <div class="fact"><b>${num(1000 / model.scale * 10, 1)} מ"מ</b><span>שווים 10 מ' במציאות</span></div>`;
  $('details').innerHTML = DETAILS.map(d => `<li class="${model.used.includes(d.id) ? '' : 'off'}"><span>${d.label}<small>${model.used.includes(d.id) ? d.source : d.when}</small></span></li>`).join('');
  $('notes').innerHTML = [...model.notes, p.missing ? 'חסר במודל: ' + p.missing : ''].filter(Boolean).map(n => `<p>${n}</p>`).join('');
  $('sources').innerHTML = `<span>הנפחים: ${p.src || 'מודל התוכנית ב"מה נבנה סביבי" (נפחי התב"ע, חלקם הערכה).'}</span>` +
    (model.context ? `<span>הקרקע והקיים: ${model.context.source}, ${model.context.fetched}. ${model.context.license}.</span>` : '') + '<span>רוחב הכבישים לפי סוג הכביש, הערכה.</span>';
  $('legend').innerHTML = S.look === 'use' ? parts.map(q => `<span><i style="background:${q.color}"></i>${q.name}${q.key.startsWith('use:') && ROOF[q.key.slice(4)] && ROOF[q.key.slice(4)].kind !== 'flat' && model.used.includes('roofs') ? ' · ' + ROOF[q.key.slice(4)].label : ''}</span>`).join('')
    : S.look === 'under' ? '<span>התחתית: מספר התוכנית, קנה המידה, סרגל וחץ צפון, חרוטים במראה</span>' : '<span>חוט בצבע אחד: הייעוד נקרא מחתימת הגג, והקרקע מהמפלסים</span>';
  const pr = PRINTERS.find(q => q.id === S.printer); $('bed').textContent = S.look === 'under' ? '' : `המשטח האפור: ${pr.x} × ${pr.y} מ"מ`;
  $('dlStl').disabled = $('dl3mf').disabled = false; $('dl3mf').textContent = 'הורדת 3MF בצבעי הייעוד'; fixed(); $('legend').classList.remove('dense');
  $('dlStl').textContent = model.fits ? 'הורדת STL' : `הורדת ${model.tiles.nx * model.tiles.ny} אריחי STL`;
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
  $('notes').innerHTML = [`${num(c.trees)} עצים, ${num(c.marks)} סימוני ריהוט ותשתית, ${num(c.opens)} פתחים בחזיתות.`, ...model.notes].map(n => `<p>${n}</p>`).join('') +
    '<h3>ארבעת החוטים</h3>' + model.filaments.map(f => `<p class="fil"><i style="background:${FILAMENTS[f.f - 1].color}"></i><b>${FILAMENTS[f.f - 1].name}:</b> ${[...new Set(f.parts.map(n => n.replace(/ \(בקומת הקרקע\)$/, '').replace(/^בניין .*$/, 'בניינים')))].join(', ')}</p>`).join('');
  $('sources').innerHTML = `<span>המודל: ${p.src}.</span><span>הנתונים מאפליקציית תוכניות הבינוי (PLANS-GH), תיק ${p.slug.replace('tb-', '')}.</span><span>גובה הקומות והפתחים: הנחות של המודל, מסומנות שם.</span>`;
  const seen = new Set(), leg = parts.filter(q => { const n = q.key.startsWith('bld:') ? 'בניינים' : q.name.replace(' (בקומת הקרקע)', ''); if(seen.has(n)) return false; seen.add(n); q.legend = n; return true; });
  $('legend').classList.add('dense');
  $('legend').innerHTML = S.look === 'print' ? FILAMENTS.map(f => `<span><i style="background:${f.color}"></i>חוט ${f.id}: ${f.use}</span>`).join('')
    : leg.filter(q => S.look !== 'plate' || q.group === 'plate').map(q => `<span><i style="background:${q.color}"></i>${q.legend}</span>`).join('');
  const pr = PRINTERS.find(q => q.id === S.printer); $('bed').textContent = `המשטח האפור: ${pr.x} × ${pr.y} מ"מ`;
  $('dlStl').disabled = $('dl3mf').disabled = !model.fits;
  $('dlStl').textContent = 'הורדת STL: לוח ובניינים'; $('dl3mf').textContent = 'הורדת 3MF: לוח צבעוני ובניינים';
  $('notPrinted').innerHTML = SITE_NOT_PRINTED.map(n => `<li><b>${n.what}:</b> ${n.why}</li>`).join('');
  $('slicer').innerHTML = `<span>שכבה ${SLICER.layer} מ"מ, ${SLICER.walls} דפנות, מילוי ${SLICER.infill}% (${SLICER.pattern}). בלי תמיכות.</span><span>הדפסה ראשונה: לוח הפיתוח, בארבעה חוטים. מעל ${num(PLATE.top + PLATE.rise, 1)} מ"מ מודפס רק הירוק.</span><span>הדפסה שנייה: הבניינים, בחוט אחד. הם מונחים בקובץ ליד הלוח.</span><span>מרווח השקע: ${PLATE.clear} מ"מ מכל צד. אם הבניין הדוק, משייפים קלות את הבסיס.</span>`;
}
function fixed(){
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
  const my = ++job; listPlans(); controls();
  const q = new URLSearchParams(); q.set('plan', S.slug); if(S.printer !== DEFAULT_PRINTER) q.set('printer', S.printer); if(S.scale !== 'auto') q.set('scale', S.scale);
  if(S.state !== 'planned') q.set('state', S.state); if(S.look !== 'use') q.set('look', S.look);
  history.replaceState(null, '', '?' + q);
  $('busy').hidden = false; $('dlStl').disabled = $('dl3mf').disabled = true;
  try{
    const r = await ask('build', { slug:S.slug, printer:S.printer, scale:S.scale, state:S.state });
    if(my !== job) return;
    model = r.model; parts = r.parts; controls(); panel(); show();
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
document.querySelectorAll('[data-look]').forEach(b => b.onclick = () => { S.look = b.dataset.look; controls(); panel(); show(); document.body.dataset.ready = S.slug + ':' + model.scale + ':' + S.state + ':' + S.look; });
$('dlStl').onclick = () => download('stl'); $('dl3mf').onclick = () => download('3mf');
$('navStandard').onclick = e => { e.preventDefault(); $('standard').showModal(); };
fixed(); controls(); resize();
plans = (await ask('init')).plans;
{ const byNumber = plans.find(p => p.number === S.slug); if(byNumber) S.slug = byNumber.slug; }   // קישור מאפליקציה אחרת מגיע עם מספר התוכנית
if(!plans.some(p => p.slug === S.slug)) S.slug = '112-101-02-3';   // הדוגמה: המרינה
run();
