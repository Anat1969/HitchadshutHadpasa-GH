// תקן ההדפסה: מה מודפס, באיזה גודל, ובאיזה קנה מידה. מקור אחד לכל המודלים.
// כל המידות כאן במילימטרים על המודל המודפס, חוץ ממה שמסומן "במציאות".
export const VERSION = '1.0.0';

// סולם קני המידה. קבוע, כדי שכל שני מודלים באותה שורה יהיו ניתנים להשוואה זה ליד זה.
export const SCALES = [200, 250, 500, 1000, 1250, 2000, 2500, 5000, 10000, 20000, 50000];

// מדפסות חוט נפוצות. גודל משטח וגובה, מ"מ. הערכים הם של היצרנים, לבדיקה מול המדפסת שבידך.
export const PRINTERS = [
  { id:'180', label:'180 × 180 (קטנה)', x:180, y:180, z:180 },
  { id:'220', label:'220 × 220 (נפוצה)', x:220, y:220, z:250 },
  // המדפסת של ענת (30.12.2026). המידות ממפרטי משווקים, לא נמדדו על המכשיר.
  { id:'256', label:'Bambu Lab X2D: 256 × 256', x:256, y:256, z:260 },
  { id:'x2d-dual', label:'Bambu Lab X2D, שתי פיות: 235 × 256', x:235.5, y:256, z:256 },
  { id:'300', label:'300 × 300', x:300, y:300, z:300 },
  { id:'350', label:'350 × 350 (גדולה)', x:350, y:350, z:350 },
];
export const DEFAULT_PRINTER = '256';
export const BED_MARGIN = 5;      // שוליים מכל צד של המשטח

// גבולות המדפסת: פיה 0.4, שכבה 0.2
export const LIMITS = { nozzle:0.4, layer:0.2, minFeature:0.8, minRelief:0.4, minWall:0.8 };

// מפלסי הקרקע. ההפרש בין מפלס למפלס: שתי שכבות, כדי שייראה ויורגש במגע.
export const GROUND = { water:1.0, road:1.4, land:1.8, lot:2.2, ridge:2.6 };
export const FRAME_MARGIN = 3;    // כמה הלוח יוצא מעבר לקו הכחול
export const RIDGE_W = 0.8;       // רוחב הקו הכחול, כרכס מורם

// במציאות (מטרים). הערכות, כשאין נתון.
export const REAL = { floor:3.3, bay:3.6, treeCrown:5, treeHeight:7 };

// מה מופיע, ומתי. התנאי נבדק על הגודל המודפס, לא על קנה המידה: כך אותו כלל נכון בכל מדפסת.
export const DETAILS = [
  { id:'lotuse', label:'צבע הייעוד על כל מגרש, לפי מבא"ת', when:'כשיש קובץ מגרשים עם שמות הייעודים', source:'התשריט, דרך "מה נבנה סביבי"' },
  { id:'split', label:'נפחים נשלפים, ופירוק לפי ייעודים', when:'כשהלוח נכנס למשטח', source:'נפחי התוכנית. החלוקה לקומות בעירוב שימושים: טבלה 5' },
  { id:'ground',  label:'קרקע בתבליט: מים, כביש, מדרכה ומגרש', when:'תמיד, כשיש נתוני קרקע', source:'OpenStreetMap ושכבת המגרשים' },
  { id:'blue',    label:'הקו הכחול כרכס מורם', when:'תמיד', source:'התוכנית' },
  { id:'volumes', label:'נפחי הבנייה, מסד ומגדל', when:'תמיד', source:'התוכנית' },
  { id:'roofs',   label:'חתימת גג לפי ייעוד', when:'כשרוחב הגג המודפס 4 מ"מ ומעלה', source:'הייעוד בתוכנית' },
  { id:'paths',   label:'שבילים ומדרגות', when:'כשרוחבם המודפס 0.8 מ"מ ומעלה', source:'OpenStreetMap' },
  { id:'trees',   label:'עצים קיימים', when:'כשקוטר הצמרת המודפס 1.2 מ"מ ומעלה', source:'OpenStreetMap' },
  { id:'floors',  label:'קווי קומות', when:'כשגובה קומה מודפסת 1.6 מ"מ ומעלה', source:'המחשה: 3.3 מ\' לקומה' },
  { id:'bays',    label:'חלוקת חזית לפתחים', when:'כשמפתח מודפס 2.4 מ"מ ומעלה', source:'המחשה: מפתח של 3.6 מ\'' },
  { id:'label',   label:'מספר התוכנית, קנה מידה, סרגל וחץ צפון בתחתית', when:'תמיד', source:'התוכנית' },
];
// מה לא מודפס, ולמה. נכתב כדי שלא יומצא.
export const NOT_PRINTED = [
  { what:'דלתות, כניסות ועמודים', why:'אין בתב"ע. יש רק בתוכנית בינוי, ורק בקנה מידה של 1:200 ומטה הם גדולים ממילימטר.' },
  { what:'מרפסות בולטות', why:'אין בתב"ע, ובליטה בלי תמיכה נופלת בהדפסה.' },
  { what:'אנשים', why:'דמות של 1.75 מ\' דקה ממילימטר בכל קנה מידה מעל 1:500.' },
  { what:'שיפועי קרקע', why:'אין מודל גבהים. הקרקע שטוחה.' },
];

// חתימת הגג: כך מבחינים בין ייעודים גם בחוט בצבע אחד.
export const ROOF = {
  residential:{ kind:'flat', label:'גג שטוח' },
  mixed:{ kind:'parapet', label:'גג שקוע במעקה' },
  commerce:{ kind:'parapet', label:'גג שקוע במעקה' },
  employment:{ kind:'parapet', label:'גג שקוע במעקה' },
  industry:{ kind:'parapet', label:'גג שקוע במעקה' },
  hotel:{ kind:'crown', label:'כתר מדורג' },
  public:{ kind:'hip', label:'גג משופע' },
  open:{ kind:'flat', label:'גג שטוח' },
  unknown:{ kind:'flat', label:'גג שטוח' },
};

// פרופיל חיתוך מומלץ. החיסכון נעשה כאן ולא בגאומטריה: הקובץ מלא, והחותך מרוקן אותו.
export const SLICER = { layer:0.2, walls:2, top:4, bottom:3, infill:8, pattern:'gyroid', supports:false, brim:false,
  note:'בלי תמיכות. כל הבליטות במודל בשיפוע של 45 מעלות או פחות, או גשר קצר מ-1 מ"מ.' };
// קבועים לאומדן. הערכה בלבד: הזמן האמיתי תלוי במדפסת ובחותך.
export const ESTIMATE = { density:1.24, flow:9, overhead:1.35, filamentPerKg:330 };

/** הקנה מידה הגדול ביותר בסולם שבו המודל נכנס למשטח. w,h: מידות התוכנית במציאות, במטרים. */
export function fitScale(wM, hM, printer){
  const bx = printer.x - 2 * BED_MARGIN, by = printer.y - 2 * BED_MARGIN;
  for(const s of SCALES){
    const w = wM * 1000 / s, h = hM * 1000 / s;
    if((w <= bx && h <= by) || (w <= by && h <= bx)) return s;
  }
  return SCALES[SCALES.length - 1];
}
/** כמה אריחים נדרשים כשבוחרים קנה מידה גדול מהמשטח. */
export function tilesFor(wMm, hMm, printer){
  const bx = printer.x - 2 * BED_MARGIN, by = printer.y - 2 * BED_MARGIN;
  return { nx:Math.max(1, Math.ceil(wMm / bx)), ny:Math.max(1, Math.ceil(hMm / by)) };
}
/** אילו פרטים יודפסו בקנה המידה הזה. */
export function detailsAt(scale){
  const k = 1000 / scale;
  return { paths: 2.5 * k >= LIMITS.minFeature, trees: REAL.treeCrown * k >= 1.2, floors: REAL.floor * k >= 1.6, bays: REAL.bay * k >= 2.4 };
}
