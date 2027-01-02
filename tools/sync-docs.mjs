#!/usr/bin/env node
// מסמכי המקור של כל תוכנית, לרשימה "מסמכי מקור" בדף המודל.
//   node tools/sync-docs.mjs <HITCHADSHUT>
// מסמכי התב"ע (הוראות, תשריטים, נספחים) נשארים במקור אחד: "מה נבנה סביבי". כאן רק הרשימה והקישורים, מטבלת plan_media.
// מסמכי תוכנית הבינוי (שרטוטי האדריכל) שמורים כאן, ב-data/docs/<slug>/, ורשומים ביד ב-data/docs/sites.json.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), src = process.argv[2];
if(!src){ console.error('חסר: הנתיב לריפו HITCHADSHUT'); process.exit(1); }
const BASE = 'https://ashdod-ma-nivne.vercel.app';
const conf = fs.readFileSync(path.join(src, 'src/lib/supabase.ts'), 'utf8');
const url = conf.match(/https:\/\/[a-z0-9]+\.supabase\.co/)[0], key = conf.match(/sb_publishable_[A-Za-z0-9_-]+/)[0];   // המפתח הציבורי של האתר, נקרא משם ולא נשמר כאן
const rows = await (await fetch(`${url}/rest/v1/plan_media?select=url,caption,sort&kind=eq.document&order=sort`, { headers:{ apikey:key } })).json();
if(!Array.isArray(rows)) { console.error('הרשימה לא התקבלה:', JSON.stringify(rows).slice(0, 200)); process.exit(1); }
const taba = {};
for(const r of rows){ const m = /^\/plans\/([^/]+)\/docs\/([^/]+\.(pdf|jpg|png))$/i.exec(r.url || ''); if(!m) continue;
  if(!fs.existsSync(path.join(src, 'public', r.url))) { console.warn('רשום בטבלה ואין קובץ:', r.url); continue; }
  (taba[m[1]] = taba[m[1]] || []).push({ title:r.caption || m[2], url:BASE + r.url }); }
const sitesIn = JSON.parse(fs.readFileSync(path.join(root, 'data/docs/sites.json'), 'utf8')), site = {};
for(const slug in sitesIn) site[slug] = sitesIn[slug].map(d => { const f = `data/docs/${slug}/${d.file}`; if(!fs.existsSync(path.join(root, f))) throw new Error('חסר קובץ: ' + f); return { title:d.title, note:d.note || '', url:f }; });
fs.writeFileSync(path.join(root, 'data/docs/index.json'), JSON.stringify({ source:'מה נבנה סביבי: plan_media. תוכניות בינוי: data/docs/sites.json', taba, site }, null, 1));
console.log(Object.keys(taba).length, 'תב"עות עם מסמכים,', Object.keys(site).length, 'תוכניות בינוי');
