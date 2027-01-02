// בדיקת המסך: node tests/ui.cjs  (מגיש את הריפו בעצמו, פותח את המרינה, מוריד STL ובודק אותו)
const { chromium } = require('playwright'); const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '..'), T = { '.html':'text/html', '.js':'text/javascript', '.mjs':'text/javascript', '.css':'text/css', '.json':'application/json', '.wasm':'application/wasm', '.svg':'image/svg+xml', '.png':'image/png', '.geojson':'application/json', '.webmanifest':'application/json', '.webp':'image/webp', '.pdf':'application/pdf', '.jpg':'image/jpeg' };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if(p === '/') p = '/index.html'; const f = path.join(ROOT, p);
  if(!f.startsWith(ROOT) || !fs.existsSync(f)){ r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type':T[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); }).listen(4311);
(async () => {
  const b = await chromium.launch(), pg = await b.newPage({ viewport:{ width:1440, height:900 } }), errs = [];
  pg.on('pageerror', e => errs.push(e.message)); pg.on('console', m => { if(m.type() === 'error' && !/ai-menu|appofapp|ERR_|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  const ok = (c, m) => { if(!c){ console.log('נכשל:', m); process.exitCode = 1; } };
  await pg.goto('http://localhost:4311/'); await pg.waitForFunction(() => document.body.dataset.ready, null, { timeout:60000 });
  ok((await pg.textContent('#title')).includes('המרינה'), 'ברירת המחדל היא המרינה');
  ok((await pg.locator('.topic').count()) === 3, 'שלוש לשוניות של סוג התוכנית'); ok((await pg.locator('.plan').count()) > 0 && (await pg.locator('.topic.on').count()) === 1, 'הרשימה מסוננת לפי הלשונית הנבחרת');
  ok((await pg.textContent('#facts')).includes('לוח וחלקים נשלפים'), 'ברירת המחדל: מודל פריק לפי ייעוד');
  { const [dz] = await Promise.all([pg.waitForEvent('download'), pg.click('#dlStl')]); ok(dz.suggestedFilename() === '112-101-02-3-1-5000-stl.zip', 'קובצי STL של המודל הפריק');
    const [d3] = await Promise.all([pg.waitForEvent('download'), pg.click('#dl3mf')]); ok(fs.readFileSync(await d3.path()).slice(0, 2).toString() === 'PK', '3MF של המודל הפריק'); }
  await pg.evaluate(() => { document.body.dataset.ready = ''; }); await pg.click('[data-split="0"]'); await pg.waitForFunction(() => document.body.dataset.ready, null, { timeout:60000 });
  ok((await pg.textContent('#facts')).includes('בחתיכה אחת'), 'גוף אחד: נכנס בחתיכה אחת');
  ok(await pg.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), 'המסך בלי גלילה');
  const [dl] = await Promise.all([pg.waitForEvent('download'), pg.click('#dlStl')]); const f = await dl.path(), u = fs.readFileSync(f);
  ok(dl.suggestedFilename() === '112-101-02-3-1-5000.stl', 'שם הקובץ'); ok(u.length === 84 + u.readUInt32LE(80) * 50 && u.length > 100000, 'STL תקין');
  const [d3] = await Promise.all([pg.waitForEvent('download'), pg.click('#dl3mf')]); ok(fs.readFileSync(await d3.path()).slice(0, 2).toString() === 'PK', '3MF תקין');
  await pg.selectOption('#scale', '2000'); await pg.waitForFunction(() => document.body.dataset.ready.includes(':2000:'));
  ok((await pg.textContent('#facts')).includes('אריחים'), 'קנה מידה גדול מהמשטח מדווח כאריחים');
  await pg.click('.topic:has-text("התחדשות")'); await pg.click('.plan:has-text("תמל/2024")'); await pg.waitForFunction(() => document.body.dataset.ready.startsWith('tamal-2024'));
  ok(location => true, ''); ok((await pg.textContent('#details')).includes('קווי קומות'), 'רשימת הפרטים');
  // מהתב"ע לתוכנית הבינוי שבתוכה, ובחזרה
  await pg.click('#related button'); await pg.waitForFunction(() => document.body.dataset.ready.startsWith('tb-1887'), null, { timeout:90000 });
  ok((await pg.textContent('#title')).includes('תוכנית הבינוי'), 'כותרת תוכנית הבינוי'); ok((await pg.textContent('#facts')).includes('בניינים נשלפים'), 'בניינים נשלפים');
  ok((await pg.textContent('#notes')).includes('ארבעת החוטים'), 'ארבעת החוטים'); ok(await pg.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1), 'בלי גלילה גם בתוכנית בינוי');
  const [s3] = await Promise.all([pg.waitForEvent('download'), pg.click('#dl3mf')]); ok(s3.suggestedFilename() === 'tb-1887-1-1000.3mf' && fs.readFileSync(await s3.path()).slice(0, 2).toString() === 'PK', '3MF של תוכנית הבינוי');
  const [sz] = await Promise.all([pg.waitForEvent('download'), pg.click('#dlStl')]); ok(sz.suggestedFilename() === 'tb-1887-1-1000-stl.zip', 'STL של תוכנית הבינוי');
  // לחיצה על מבנה פותחת את כרטיס הזכויות לפי טבלה 5
  const tap = async () => { const bx = await pg.locator('#view canvas').boundingBox(); for(const [fx, fy] of [[.5, .5], [.45, .55], [.55, .45], [.5, .62], [.42, .48]]){ await pg.mouse.click(bx.x + bx.width * fx, bx.y + bx.height * fy); if(await pg.locator('#card').isVisible()) return true; } return false; };
  ok(await tap(), 'כרטיס נפתח בלחיצה על בניין'); ok((await pg.textContent('#card')).includes('טבלה 5') && (await pg.textContent('#card')).includes('בתוכנית הבינוי'), 'הכרטיס מציג את טבלה 5 ואת תוכנית הבינוי');
  await pg.click('#card .x'); ok(!(await pg.locator('#card').isVisible()), 'הכרטיס נסגר');
  // השוואה לתב"ע: ליד, ובתוך
  await pg.click('[data-cmp="side"]'); ok((await pg.textContent('#legend')).includes('מגורים') && (await pg.textContent('#legend')).includes('לא נכנסים לקובץ'), 'ליד התב"ע: מקרא הייעודים');
  await pg.click('[data-cmp="in"]'); ok(location => true, ''); ok((await pg.textContent('#legend')).includes('השקוף'), 'בתוך התב"ע');
  await pg.click('[data-cmp="none"]');
  // שכבה שמכבים חוזרת לריצוף
  ok((await pg.locator('.layer').count()) >= 15 && (await pg.locator('.layer.off').count()) >= 5, 'רשימת השכבות, ופרטים קטנים כבויים');
  await pg.evaluate(() => { document.body.dataset.ready = ''; }); await pg.click('input[data-layer="fire"]'); await pg.waitForFunction(() => document.body.dataset.ready.startsWith('tb-1887'), null, { timeout:90000 });
  ok(await pg.locator('input[data-layer="fire"]').evaluate(i => !i.checked && i.closest('.layer').classList.contains('off')), 'רחבת כיבוי אש כובתה');
  ok((await pg.textContent('#glossary')).includes('3MF') && (await pg.textContent('#fileHelp')).includes('Bambu Studio'), 'מילון והסבר לקבצים');
  await pg.click('[data-look="plate"]'); await pg.click('#related button'); await pg.waitForFunction(() => document.body.dataset.ready.startsWith('tamal-2024'));
  ok(await tap(), 'כרטיס נפתח בלחיצה על נפח בתב"ע'); ok((await pg.textContent('#card')).includes('תא שטח'), 'כרטיס התב"ע מציג תא שטח');
  ok(!errs.length, 'שגיאות בדף: ' + errs.join(' | '));
  console.log(process.exitCode ? 'בדיקת המסך נכשלה' : 'בדיקת המסך עברה');
  // מסמכי מקור: בדף תוכנית הבינוי יש תוכנית אדריכל, הוראות ותשריט, ולחיצה פותחת חלון נפרד
  await pg.goto('http://localhost:4311/' + '?plan=tb-1887'); await pg.waitForFunction(() => document.body.dataset.ready, null, { timeout:90000 }); await pg.waitForSelector('#docs a.doc');
  { const t = await pg.$$eval('#docs a.doc', l => l.map(a => a.textContent + '|' + a.getAttribute('href')));
    ok(t.length >= 5, 'מסמכי מקור בדף תוכנית הבינוי: ' + t.length); ok(t.some(x => x.includes('4215-J-1')), 'תוכנית האדריכל ברשימה'); ok(t.some(x => x.includes('horaot.pdf')) && t.some(x => x.includes('tashrit.pdf')), 'הוראות ותשריט ברשימה');
    const [pop] = await Promise.all([pg.waitForEvent('popup'), pg.click('#docs a.doc.site')]); await pop.waitForURL(/4215-J-1/, { timeout:15000 }).catch(() => {}); ok(/4215-J-1/.test(pop.url()), 'המסמך נפתח בחלון נפרד: ' + pop.url()); const vs = pop.viewportSize(); await pop.close(); }
  await pg.goto('http://localhost:4311/' + '?plan=tamal-2024'); await pg.waitForFunction(() => document.body.dataset.ready, null, { timeout:90000 }); await pg.waitForSelector('#docs a.doc');
  ok((await pg.$$eval('#docs a.doc', l => l.length)) >= 5, 'בדף התב"ע: המסמכים שלה ושל תוכנית הבינוי שבתוכה');
  await b.close(); srv.close();
})().catch(e => { console.log('נכשל:', e.message); process.exit(1); });
